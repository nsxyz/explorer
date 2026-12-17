const { payment, record: encodeRecord, fragments, key, vin } = require('../../tests/native-fixtures.cjs');
const { decodeNativeRecord: decodeRecord } = require('./native-records.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chainAdapter } = require('./index.cjs');
const { dataOutput, MAX_BASE_BLOCK_BYTES } = require('./bitcoin-records.cjs');
const identity = { chain: 'bitcoin', genesis: 'a'.repeat(64) };
const input = memo => ({ chain: identity.chain, network: identity.genesis, kind: 'record',
  destination: Buffer.from('Box/+0+1/+0+1/+0+1').toString('base64'), memo, nonce: 1 });
function script(payload) {
  let push;
  if (payload.length <= 75) push = Buffer.from([payload.length]);
  else if (payload.length <= 255) push = Buffer.from([76, payload.length]);
  else if (payload.length <= 65535) { push = Buffer.alloc(3); push[0] = 77; push.writeUInt16LE(payload.length, 1); }
  else { push = Buffer.alloc(5); push[0] = 78; push.writeUInt32LE(payload.length, 1); }
  return Buffer.concat([Buffer.from([0x6a]), push, payload]).toString('hex');
}
test('large memos round trip without changing bytes or Unicode', () => {
  for (const memo of ['x'.repeat(8192), 'x'.repeat(8193), 'x'.repeat(20000), '🪐'.repeat(20000)]) {
    const payload = encodeRecord(input(memo));
    assert.equal(decodeRecord(payload, identity).record.memo, memo);
    assert.equal(decodeRecord(dataOutput(script(payload)), identity).record.memo, memo);
    assert.equal(decodeRecord(Buffer.from(payload.toString().replace('"nonce":1', '"nonce":0')), identity), null);
  }
});
test('shared record encoding has no chain-specific byte budget; Bitcoin rejects impossible outputs', () => {
  const large = input('x'.repeat(MAX_BASE_BLOCK_BYTES));
  const payload = encodeRecord(large);
  assert.equal(decodeRecord(payload, identity).record.memo.length, MAX_BASE_BLOCK_BYTES);
  assert.equal(dataOutput(script(payload)), null);
  const destination = Buffer.from('LongName'.repeat(1024) + '/+0+1/+0+1/+0+1').toString('base64');
  assert.equal(decodeRecord(encodeRecord({ ...input(''), destination }), identity).record.destination, destination);
});
test('Bitcoin data pushes accept all size encodings and reject truncation, trailing bytes and impossible lengths', () => {
  for (const size of [75, 76, 255, 256, 65535, 65536, MAX_BASE_BLOCK_BYTES - 6]) {
    const payload = Buffer.alloc(size, 0x61), hex = script(payload);
    assert.deepEqual(dataOutput(hex), payload);
    assert.equal(dataOutput(hex.slice(0, -2)), null);
    assert.equal(dataOutput(hex + '00'), null);
  }
  for (const hex of ['6a4e', '6a4e010000', '6a4effffffff', '6a4e00000100', '6a4f', '6a4d0001ff', '6a4c02ff']) assert.equal(dataOutput(hex), null);
});
test('confirmed Bitcoin history reads large records without imposing local relay policy', async () => {
  const { BitcoinAdapter } = require('./bitcoin.cjs');
  const memo = 'color: blue;' + ' '.repeat(70000), payload = encodeRecord(input(memo));
  const rpc = async method => {
    if (method === 'getblockchaininfo') return { chain: 'regtest', blocks: 0, bestblockhash: identity.genesis, initialblockdownload: false };
    if (method === 'getblockhash') return identity.genesis;
    if (method === 'getblock') return { hash: identity.genesis, height: 0, time: 1, tx: [{ vin, txid: 'b'.repeat(64), vout: [payment(payload), { scriptPubKey: { hex: script(payload) } }] }] };
    return 1;
  };
  const adapter = new BitcoinAdapter({}, undefined, rpc); await adapter.connect();
  const history = await adapter.history(key);
  assert.equal(history.entries.length, 1); assert.equal(history.entries[0].transaction.memo, memo);
});
