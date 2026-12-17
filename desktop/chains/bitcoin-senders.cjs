const { spatialPath } = require('./spatial-path.cjs');
const { createHash, ECDH } = require('node:crypto');
const { decodeNativeRecord, localTenantControl } = require('./native-records.cjs');
const { dataOutput } = require('./bitcoin-records.cjs');
const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest();
// Providers supply confirmed transactions and spent outputs. Check the
// actual spent script and signature mode before attributing all outputs.
function senders(tx) {
  const keys = new Set();
  for (const input of tx.vin ?? []) {
    if (input.coinbase !== undefined) continue;
    const script = input.prevout?.scriptPubKey?.hex;
    if (!script) throw Error('Bitcoin Core must provide spent outputs for sender verification');
    if (/^5120[a-f0-9]{64}$/.test(script)) {
      const witness = input.txinwitness ?? [];
      const stack = witness.length > 1 && witness.at(-1).startsWith('50') ? witness.slice(0, -1) : witness;
      if (stack.length === 1 && /^[a-f0-9]{128}(?:01|81)?$/.test(stack[0])) {
        keys.add(Buffer.from('02' + script.slice(4), 'hex').toString('base64'));
      }
      continue;
    }
    let signature, key;
    if (/^0014[0-9a-f]{40}$/.test(script) && input.txinwitness?.length === 2) {
      [signature, key] = input.txinwitness;
    } else if (/^76a914[0-9a-f]{40}88ac$/.test(script)) {
      const bytes = Buffer.from(input.scriptSig?.hex ?? '', 'hex');
      const end = 1 + bytes[0];
      if (end + 1 + bytes[end] !== bytes.length) continue;
      signature = bytes.subarray(1, end).toString('hex');
      key = bytes.subarray(end + 1).toString('hex');
    } else continue;
    if (!/^30(?:[a-f0-9]{2}){7,71}(01|81)$/.test(signature) || !/^(0[23][a-f0-9]{64}|04[a-f0-9]{128})$/.test(key)) continue;
    const bytes = Buffer.from(key, 'hex');
    if (hash('ripemd160', hash('sha256', bytes)).toString('hex') !== script.slice(script.length === 44 ? 4 : 6, script.length === 44 ? undefined : -4)) continue;
    keys.add(ECDH.convertKey(bytes, 'secp256k1', undefined, 'base64', 'compressed'));
  }
  return keys;
}
// A memo can describe only the immediately preceding recipient. No data
// output by itself creates a spatial declaration.
function recipient(hex) {
  const match = /^(?:76a914([a-f0-9]{40})88ac|a914([a-f0-9]{40})87|0014([a-f0-9]{40})|(?:0020|5120)([a-f0-9]{64})|21([a-f0-9]{66})ac|41([a-f0-9]{130})ac)$/.exec(hex);
  if (!match) return null;
  return spatialPath(Buffer.from(match.slice(1).find(Boolean), 'hex'));
}
function control(decoded) {
  if (!decoded) return false;
  const key = Buffer.from(decoded.destination, 'base64');
  return localTenantControl(decoded.record) && key.length === 33 && [2,3].includes(key[0]) &&
    key.toString('base64') === decoded.destination;
}
function nativeOutput(hex, identity) {
  const payload = dataOutput(hex);
  return payload ? control(decodeNativeRecord(payload, identity)) : recipient(hex);
}
function satoshis(out) {
  const amount = out.sats ?? Math.round(out.value * 1e8);
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > 2100000000000000) throw Error('Invalid Bitcoin output amount');
  return amount;
}
function nativeEntries(block, identity) {
  const entries = [];
  for (const [index, tx] of block.tx.entries()) {
    let authors;
    for (const [output, out] of tx.vout.entries()) {
      const hex = out.scriptPubKey?.hex;
      const destination = recipient(hex);
      let decoded, amount = 0;
      if (destination) {
        const bytes = dataOutput(tx.vout[output+1]?.scriptPubKey?.hex);
        const memo = decodeNativeRecord(bytes, identity);
        const attached = memo && !control(memo) && memo.destination === destination;
        if (!attached && destination.endsWith('/')) continue;
        const record = attached ? memo.record : { chain: identity.chain, network: identity.genesis, kind: 'record', memo: '', nonce: 1 };
        decoded = { destination, record: { ...record, destination }, script: hex };
        amount = satoshis(out);
      } else {
        decoded = decodeNativeRecord(dataOutput(hex), identity);
        if (!control(decoded)) continue;
      }
      authors ??= senders(tx);
      for (const from of authors) entries.push({ ...decoded, tenant: !destination, amount, record: { ...decoded.record, from },
        txid: tx.txid, index, output, height: block.height, block: block.hash, time: block.time });
    }
  }
  return entries;
}
module.exports = { nativeEntries, nativeOutput, senders, recipient };
