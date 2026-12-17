const { createRecordAssembler, exactAmount } = require('./fragments.cjs');
function comparePosition(a, b) {
  return a.height - b.height || a.index - b.index || a.output - b.output;
}

// Also check adapters that construct their own histories. Reordering after
// assembly cannot repair a fragment completed at the wrong chain position.
function assertCanonicalHistory(entries) {
  const ids = new Set();
  let previous;
  for (const entry of entries) {
    if (![entry.height, entry.index, entry.output].every(n => Number.isSafeInteger(n) && n >= 0)
        || (previous && comparePosition(previous, entry) >= 0)) {
      throw Error('History positions must be strictly increasing');
    }
    if (typeof entry.id !== 'string' || !entry.id || ids.has(entry.id)) {
      throw Error('History requires unique record IDs');
    }
    ids.add(entry.id);
    previous = entry;
  }
}

function sceneHistory(identity, key, status, records) {
  const assemble = createRecordAssembler();
  const entries = records.filter(entry => entry.record.from === key)
    .sort(comparePosition)
    .map(assemble)
    .filter(entry => entry?.record.kind === 'record').map(entry => ({
    id: `${entry.txid}:${entry.output}`, block: entry.block, height: entry.height, index: entry.index, output: entry.output,
    transaction: { from: key, to: entry.destination, recipientKind: entry.tenant ? 'tenant' : 'spatial', memo: entry.record.memo, time: entry.time, nonce: entry.record.nonce, amount: exactAmount(entry.amount), fee: 0 }
  }));
  if (Buffer.byteLength(JSON.stringify(entries)) > 8 * 1024 * 1024) throw Error('Address history exceeds the 8 MiB viewer limit; scene was not truncated or applied');
  return { chain: identity.chain, network: identity.genesis, key, ...status, entries };
}
module.exports = { sceneHistory, assertCanonicalHistory };
