const { networkToken } = require('./identity.cjs');
// Payloads carry content only. The adapter supplies authenticated senders.
const { fragmentInfo } = require('./records.cjs');
const magic = Buffer.from('CTNS\0');
function validate(input) {
  const { chain, network, kind, destination, memo, nonce } = input;
  if ('from' in input || 'signature' in input) throw Error('The transaction supplies the sender');
  if (!/^[a-z][a-z0-9-]*$/.test(chain) || !networkToken(network)
    || !['record','fragment'].includes(kind) || !Number.isSafeInteger(nonce) || nonce < 1
    || typeof memo !== 'string' || Buffer.from(memo).toString() !== memo) throw Error('Invalid native record');
  const path = Buffer.from(destination, 'base64').toString();
  if (!path || /[\x00-\x1f\x7f]/.test(path) || Buffer.from(path).toString('base64') !== destination) throw Error('Invalid destination');
  if (kind === 'fragment') fragmentInfo(memo);
  return Buffer.concat([magic, Buffer.from(JSON.stringify({ chain, network, kind, destination, memo, nonce }))]);
}
function nativePayload(payload) { return payload?.subarray(0, magic.length).equals(magic); }
function decodeNativeRecord(payload, identity) {
  if (!nativePayload(payload)) return null;
  try {
    const record = JSON.parse(payload.subarray(magic.length).toString());
    if (record.chain !== identity.chain || record.network !== identity.genesis || !validate(record).equals(payload)) return null;
    return { record, destination: Buffer.from(record.destination, 'base64').toString() };
  } catch { return null; }
}
function localTenantControl(record) {
  return record.kind === 'record' && /^node\s*:\s*primary\s*;?\s*$/i.test(record.memo);
}
module.exports = { nativePayload, decodeNativeRecord, localTenantControl };
