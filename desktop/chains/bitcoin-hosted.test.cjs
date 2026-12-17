const { test } = require('node:test');
const assert = require('node:assert/strict');
const { HostedProvider, scripts } = require('./bitcoin-hosted.cjs');
const { BitcoinAdapter, settings } = require('./bitcoin.cjs');
const { payment, key, sender, record, fragments } = require('../../tests/native-fixtures.cjs');
const hash = n => n.toString(16).padStart(64,'0');
const tip = hash(100), block = hash(99);
const json = value => Response.json(value);
function transaction(n, payload, pub = sender) {
  const size = Buffer.alloc(2); size.writeUInt16LE(payload.length);
  return { txid: hash(n), status: { confirmed:true, block_height:99, block_hash:block, block_time:123 },
    vin: [{ prevout:{ scriptpubkey:'5120'+pub.slice(2) }, witness:['11'.repeat(64)] }],
    vout: [{value:1234,scriptpubkey:payment(payload).scriptPubKey.hex},{value:0, scriptpubkey:'6a4d'+size.toString('hex')+payload.toString('hex') }] };
}
test('default is read-only hosted history, explicit RPC settings select local history', () => {
  assert.equal(settings().provider,'auto');
  assert.equal(settings({ rpcUrl:'http://localhost:18443/' }).provider,'core');
  assert.deepEqual(new BitcoinAdapter().capabilities, { history: true });
});
test('retry starts over, orders by block position, deduplicates scripts and excludes other senders', async () => {
  const adapter = new BitcoinAdapter();
  const { genesis } = await adapter.connect();
  const input = { chain:'bitcoin',network:genesis,kind:'record',nonce:1,destination:Buffer.from('Box/+0+1/+0+1/+0+1').toString('base64'),memo:'color: blue;' };
  const memo = 'content-kind: text; content-text: ' + 'hello'.repeat(180);
  const parts = fragments({...input,memo,nonce:2});
  const page = [transaction(1,record(input)), ...parts.map((p,i)=>transaction(i+2,p))];
  while (page.length < 25) page.push(transaction(page.length+1,record(input),'02'+'aa'.repeat(32)));
  const calls = [];
  adapter.provider = new HostedProvider(async (url, options) => {
    assert.equal(options.method,'GET'); assert.equal(options.credentials,'omit');
    const { hostname, pathname } = new URL(url); calls.push(hostname);
    if (pathname === '/api/blocks') return json([{id:tip,height:100}]);
    if (pathname.endsWith('/chain')) return json(page);
    if (pathname.endsWith('/'+hash(25))) return hostname === 'blockstream.info' ? new Response('',{status:429}) : json([]);
    if (pathname.endsWith('/txids')) return json([hash(2),hash(3),hash(4),hash(1)]);
    if (pathname.endsWith('/block-height/99')) return new Response(block);
    if (pathname.endsWith('/tip/hash')) return new Response(tip);
    throw Error(pathname);
  });
  const history = await adapter.history(key);
  assert.equal(calls[0],'blockstream.info'); assert.equal(history.provider,'mempool.space');
  assert.deepEqual(history.entries.map(e=>e.transaction.memo),[memo,input.memo]);
  assert.deepEqual(history.entries.map(e=>e.transaction.amount),[String(1234*parts.length),'1234']);
  assert.deepEqual(history.entries.map(e=>e.index),[2,3]);
  assert.equal(scripts(key).length,4);
});
test('cancellation never sends a fallback request', async () => {
  const controller = new AbortController(); let calls = 0;
  const provider = new HostedProvider(async () => { calls++; controller.abort(); throw Error('aborted'); });
  await assert.rejects(provider.records(key,controller.signal), /abort/i); assert.equal(calls,1);
});
test('unstable tips never return partial history', async () => {
  const provider = new HostedProvider(async url => url.endsWith('/blocks') ? json([{id:tip,height:100}]) :
    url.endsWith('/tip/hash') ? new Response(hash(101)) : json([]));
  await assert.rejects(provider.records(key),/tip changed/);
});
