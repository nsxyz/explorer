const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EthereumAdapter, address, identity } = require('./ethereum.cjs');
const { Blockscout } = require('./blockscout.cjs');
const { sender, key, fragments, record } = require('../../tests/native-fixtures.cjs');

const account = '0x7e5f4552091a69125d5dfcb7b8c2659029395bdf';
const path = 'Box/+0+1/+0+1/+0+1';
const recipient = '0x' + Buffer.from((path + '/').padEnd(27,'0') + '=', 'base64').toString('hex');
const hash = n => n.toString(16).padStart(64, '0');
const tx = (position, input, overrides = {}) => ({
  from: { hash: account }, to: { hash: recipient }, status: 'ok', block_number: 10, position,
  timestamp: '2026-01-01T00:00:00.000000Z', hash: '0x' + hash(position),
  raw_input: '0x' + Buffer.from(input).toString('hex'), value: '1000000000000000001', ...overrides
});
function fixture(items) {
  return new EthereumAdapter({
    block: async n => n ? hash(n) : identity.genesis,
    status: async () => ({ height: 11, tip: hash(11) }),
    async *outgoing(value) { assert.equal(value, account); yield* items; },
  });
}
test('Ethereum addresses and public keys identify the same sender', async () => {
  for (const value of [sender, key, account, account.toUpperCase()]) assert.equal(address(value), account);
  assert.throws(() => address(hash(1)));
  const adapter = fixture([]);
  assert.deepEqual(await adapter.connect(), identity);
  const history = await adapter.history(account);
  adapter.provider.block = async () => hash(0);
  await assert.rejects(adapter.connect(), /mainnet/);
  await assert.rejects(adapter.history(account), /reorganized/);
});
test('only successful outgoing recipient-bound records compose in canonical order with exact wei', async () => {
  const input = { chain: 'ethereum', network: identity.genesis, nonce: 2,
    destination: Buffer.from(path).toString('base64'), memo: 'color: blue;' };
  const [a,b] = fragments(input, 6);
  const items = [tx(4,b),tx(3,a),tx(3,a),tx(1,'geometry: cone;'),tx(2,''),
    tx(5,'ignore',{status:'error'}),tx(6,'ignore',{to:null}),tx(7,'ignore',{from:{hash:recipient}}),
    tx(8,'ignore',{block_number:12}),tx(9,'ignore',{to:{hash:account}}),
    tx(10,record({...input,kind:'record',destination:Buffer.from('Other/').toString('base64')}))];
  const result = await fixture(items).history(sender);
  assert.deepEqual(result.entries.map(e=>e.transaction.memo), ['geometry: cone;', '', input.memo]);
  assert.ok(result.entries.every(e=>e.transaction.to === path));
  assert.equal(result.entries[2].transaction.amount,'2000000000000000002');
});
test('tenant pointers use recipient bytes', async () => {
  const target = { to: { hash: '0x' + '12'.repeat(20) } };
  const adapter = fixture([tx(1, 'color: red;'), tx(2, 'node: primary', target),
    tx(3, 'node: wss://other.invalid', target), tx(4, 'node: secondary', target)]);
  const history = await adapter.history(account);
  assert.equal(history.entries.length, 2);
  assert.equal(history.entries[1].transaction.to, Buffer.alloc(20,18).toString('base64'));
});
test('Blockscout follows outgoing cursors and rejects a stalled page', async () => {
  let calls = 0;
  const provider = new Blockscout(async url => {
    assert.equal(new URL(url).searchParams.get('filter'),'from');
    return Response.json({items:[++calls],next_page_params:{index:1,filter:'to'}});
  });
  const rows = [];
  await assert.rejects(async () => { for await (const row of provider.outgoing(account)) rows.push(row); }, /pagination/);
  assert.deepEqual(rows,[1,2]);
});

test('20-byte namespace recipients bind plain and fragmented xyz memos to the credited namespace', async () => {
  const namespace = 'House/Room/Item/';
  const to = { hash: '0x' + Buffer.from('House/Room/Item//0000000000=', 'base64').toString('hex') };
  assert.equal(to.hash.length, 42);
  const memo = 'xyz: +125c+2/+50c+1/+250c+1; geometry: cone; color: blue';
  const input = { chain: 'ethereum', network: identity.genesis, nonce: 3,
    destination: Buffer.from(namespace).toString('base64'), memo };
  const chunks = fragments(input, 10);
  const mismatch = record({ ...input, kind: 'record', destination: Buffer.from('Other/').toString('base64') });
  const history = await fixture([tx(1, memo, { to }), tx(2, mismatch, { to }),
    ...chunks.map((part, index) => tx(index + 3, part, { to }))]).history(account);
  assert.deepEqual(history.entries.map(({ transaction }) => [transaction.to, transaction.memo]),
    [[namespace, memo], [namespace, memo]]);
});
