const { createHash } = require('node:crypto');
const { fragmentInfo } = require('./records.cjs');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const VIEWER_FRAGMENT_BYTES = 8 * 1024 * 1024;

// Feed authenticated records in canonical chain order. State is fresh for each
// pinned history read, so missing/reorged fragments cannot survive a rollback.
function createRecordAssembler(maxBytes = VIEWER_FRAGMENT_BYTES) {
  const groups = new Map(); let receivedBytes = 0;
  return entry => {
    const { record } = entry;
    if (record.kind !== 'fragment') return entry;
    const info = fragmentInfo(record.memo);
    if (info.bytes > maxBytes) throw Error('Fragmented record exceeds viewer memory limit');
    const key = JSON.stringify([record.chain, record.network, record.from, record.destination, entry.script, record.nonce, info.hash, info.bytes, info.count]);
    let group = groups.get(key);
    if (!group) { group = { parts: new Map(), amount: 0n, dataBytes: 0, done: false }; groups.set(key, group); }
    if (group.done) return null;
    const previous = group.parts.get(info.index);
    if (previous) {
      if (!previous.equals(info.data)) { group.done = true; group.parts.clear(); }
      return null;
    }
    // Count encoded input too: tiny fragments must not evade the memory budget.
    receivedBytes += Buffer.byteLength(JSON.stringify(record));
    if (receivedBytes > maxBytes) throw Error('Fragment history exceeds viewer memory limit');
    group.amount += BigInt(exactAmount(entry.amount));
    group.dataBytes += info.data.length;
    if (group.dataBytes > info.bytes) { group.done = true; group.parts.clear(); return null; }
    group.parts.set(info.index, info.data);
    if (group.parts.size !== info.count) return null;
    const chunks = [...group.parts].sort(([a], [b]) => a - b).map(([, data]) => data);
    const length = chunks.reduce((sum, data) => sum + data.length, 0);
    group.done = true; group.parts.clear();
    if (length !== info.bytes) return null;
    const bytes = Buffer.concat(chunks);
    if (digest(bytes) !== info.hash) return null;
    let memo;
    try { memo = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
    // This is a normalized history projection, not a newly signed wire record.
    // Position identifies the fragment that completed the group.
    return { ...entry, amount: group.amount.toString(), record: { ...record, kind: 'record', memo } };
  };
}
function exactAmount(value = 0) {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return String(value);
  if (typeof value === 'string' && /^(0|[1-9][0-9]*)$/.test(value)) return value;
  throw Error('Expected an exact nonnegative integer amount');
}
module.exports = { createRecordAssembler, exactAmount };
