const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { fragments: parts, record, key } = require('../../tests/native-fixtures.cjs');
const { decodeNativeRecord } = require('./native-records.cjs');
const { createRecordAssembler } = require('./fragments.cjs');
const identity = { chain:'bitcoin', genesis:'0'.repeat(64) };
const input = (memo = 'content-text: ' + '🏠漢字'.repeat(200)) => ({ chain:'bitcoin',network:identity.genesis,kind:'record',nonce:42,memo,destination:Buffer.from('House/+0+1/+0+1/+0+1').toString('base64') });
const entries = payloads => payloads.map((payload,height) => {
  const decoded = decodeNativeRecord(payload,identity);
  decoded.record.from = key;
  return { ...decoded, height };
});
const assemble = values => values.map(createRecordAssembler()).filter(Boolean);
function change(entry, changes, recordChanges = {}) {
  const updated = { ...entry.record, ...recordChanges, memo: JSON.stringify({ ...JSON.parse(entry.record.memo), ...changes }) };
  require('./records.cjs').fragmentInfo(updated.memo);
  return { ...entry, record: updated };
}
test('reassembles a Unicode property larger than one output', () => {
  const value = input('🏠'.repeat(260000));
  assert.equal(assemble(entries(parts(value, 70000)))[0].record.memo, value.memo);
});
test('missing fragments stay invisible; out-of-order chunks complete only once at arrival position', () => {
  const values = entries(parts(input()));
  assert.deepEqual(assemble(values.slice(1)), []);
  const result = assemble([...values.slice(1).reverse(), values[0], ...values]);
  assert.equal(result.length, 1); assert.equal(result[0].height, 0);
});
test('interleaved records retain completion order and fragments do not partially overwrite properties', () => {
  const values = entries(parts(input())), regular = entries([record(input('color: red;'))])[0];
  const result = assemble([values[0], regular, ...values.slice(1)]);
  assert.deepEqual(result.map(e => e.record.memo), ['color: red;', input().memo]);
});
test('fragment groups isolate author, path, nonce, chain and network', () => {
  const values = entries(parts(input()));
  for (const changes of [{ nonce: 43 }, { destination: 'other' }, { chain: 'other' }, { network: '1'.repeat(64) }, { from: 'other' }]) {
    assert.deepEqual(assemble([change(values[0], {}, changes), ...values.slice(1)]), []);
  }
});
test('conflicting duplicate chunks invalidate a group; exact duplicates are harmless', () => {
  const values = entries(parts(input()));
  assert.equal(assemble([values[0], values[0], ...values.slice(1)]).length, 1);
  assert.deepEqual(assemble([values[0], change(values[0], { data: Buffer.from('wrong').toString('base64') }), ...values.slice(1)]), []);
});
test('wrong hashes, lengths, or invalid UTF-8 never become scene records', () => {
  const values = entries(parts(input()));
  assert.deepEqual(assemble(values.map(e => change(e, { hash: '0'.repeat(64) }))), []);
  assert.deepEqual(assemble(values.map(e => change(e, { bytes: JSON.parse(e.record.memo).bytes + 1 }))), []);
  const bytes = Buffer.from([0xc3, 0x28]);
  const hash = createHash('sha256').update(bytes).digest('hex');
  assert.deepEqual(assemble(values.slice(0, 2).map((e, index) => change(e, { hash, bytes: 2, count: 2, index, data: bytes.subarray(index, index + 1).toString('base64') }))), []);
});
test('fragment parsing rejects malformed metadata', () => {
  const value = entries(parts(input()))[0];
  for (const changes of [{ count: 1 }, { index: -1 }, { index: 999999 }, { bytes: 0 }, { data: 'a=' }, { extra: 1 }, { hash: 'bad' }]) {
    assert.throws(() => change(value, changes));
  }
});
test('fragment metadata and data cannot bypass viewer memory limits', () => {
  const values = entries(parts(input()));
  assert.throws(() => createRecordAssembler(10)(values[0]), /viewer memory limit/);
  assert.throws(() => values.map(createRecordAssembler(Buffer.byteLength(input().memo))), /viewer memory limit/);
});
test('reassembly preserves a leading Unicode BOM as property data', () => {
  const value = input('\ufeff' + 'x'.repeat(1000));
  assert.equal(assemble(entries(parts(value)))[0].record.memo, value.memo);
});
