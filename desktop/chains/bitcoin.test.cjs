const { payment, record: encodeRecord, fragments, key, vin } = require('../../tests/native-fixtures.cjs');
const { decodeNativeRecord: decodeRecord } = require('./native-records.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { BitcoinAdapter, settings, dataOutput } = require('./bitcoin.cjs');
const { chainAdapter, supportedChains } = require('./index.cjs');
const genesis = '0'.repeat(64), hash = n => n.toString(16).padStart(64, '0');
function record(destination = 'House/Room/Item/+0+2/+0+1/+0+1', nonce = 1, kind = 'record') {
  return encodeRecord({ chain: 'bitcoin', network: genesis, from: key, destination: Buffer.from(destination).toString('base64'), memo: kind === 'unknown' ? '' : 'geometry: cone; color: blue;', nonce, kind });
}
function script(payload) { const size = Buffer.alloc(2); size.writeUInt16LE(payload.length); return Buffer.concat([Buffer.from([0x6a, 0x4d]), size, payload]).toString('hex'); }
function fixture(directory) {
  let blocks = [ { hash: genesis, height: 0, time: 100, tx: [] },
    { hash: hash(1), previousblockhash: genesis, height: 1, time: 101, tx: [{ vin, txid: hash(11), vout: [payment(record()), { scriptPubKey: { hex: script(record()) } }, { scriptPubKey: { hex: script(record('invalid', 2, 'unknown')) } }] }] } ];
  let pruned = false;
  const calls = [];
  const rpc = async (method, params, signal) => {
    signal?.throwIfAborted(); calls.push([method, params]);
    if (method === 'getblockchaininfo') return { chain: 'regtest', blocks: blocks.length - 1, bestblockhash: blocks.at(-1).hash, difficulty: 1, initialblockdownload: false, pruned, pruneheight: pruned ? 1 : 0 };
    if (method === 'getblockhash') return blocks[params[0]].hash;
    if (method === 'getblock') return blocks.find(b => b.hash === params[0]);
    if (method === 'getconnectioncount') return 2;
    throw Error(method);
  };
  return { adapter: new BitcoinAdapter({}, directory, rpc), calls, setBlocks: next => { blocks = next; }, prune: () => { pruned = true; } };
}
test('Bitcoin is the default; cookie credentials cannot be sent off-device', () => {
  assert.equal(supportedChains[0], 'bitcoin'); assert.throws(() => chainAdapter('unknown'));
  for (const rpcUrl of ['https://example.com', 'http://127.0.0.1.evil/', 'http://user:pass@localhost/', 'http://localhost/wallet/x']) assert.throws(() => settings({ rpcUrl }));
  assert.throws(() => settings({ startHeight: -1 })); assert.throws(() => settings({ unsupported: true }));
  assert.deepEqual(Object.keys(settings()).sort(), ['cookieFile', 'provider', 'rpcUrl', 'startHeight']);
});
test('native Base64 records preserve full nsxyzdsl paths; tampering and cross-chain replay fail', () => {
  const payload = record(), identity = { chain: 'bitcoin', genesis };
  assert.equal(decodeRecord(payload, identity).destination, 'House/Room/Item/+0+2/+0+1/+0+1');
  assert.equal(decodeRecord(payload, { chain: 'other', genesis }), null);
  assert.equal(decodeRecord(payload, { chain: 'bitcoin', genesis: hash(1) }), null);
  assert.equal(decodeRecord(Buffer.from(payload.toString().replace('CTNS', 'JUNK')), identity), null);
  assert.equal(decodeRecord(Buffer.from('not a record'), identity), null);
  assert.equal(dataOutput('6a4dff'), null); assert.equal(dataOutput('76a9'), null);
  assert.equal(dataOutput(script(payload) + '00'), null);
  assert.deepEqual(dataOutput(script(payload)), payload);
});
test('Bitcoin blocks normalize to viewer history, with output order and duplicate suppression', async () => {
  const f = fixture(); await f.adapter.connect();
  const history = await f.adapter.history(key);
  assert.equal(history.entries.length, 1); assert.equal(history.entries[0].transaction.to, 'House/Room/Item/+0+2/+0+1/+0+1');
  assert.equal(history.entries[0].transaction.time, 101); assert.equal(history.entries[0].output, 0);
  assert.equal(history.indexedHeight, 1);
  assert.deepEqual(await f.adapter.history(key), history);
  assert.equal(f.calls.filter(([method, params]) => method === 'getblock' && params[1] === 2).length, 2, 'subsequent lookups reuse index');
  await assert.rejects(f.adapter.history(key, { network: genesis, tip: hash(4) }), /tip changed/);
});
test('a shorter reorganization removes orphaned records', async () => {
  const f = fixture(); await f.adapter.connect(); await f.adapter.history(key);
  f.setBlocks([{ hash: genesis, height: 0, time: 100, tx: [] }]);
  assert.equal((await f.adapter.history(key)).entries.length, 0);
});
test('replacement blocks replace orphaned scenes; cancellation and missing pruned history fail closed', async () => {
  const f = fixture(); await f.adapter.connect(); await f.adapter.history(key);
  f.setBlocks([{ hash: genesis, height: 0, time: 100, tx: [] }, { hash: hash(2), previousblockhash: genesis, height: 1, time: 102, tx: [{ vin, txid: hash(12), vout: [payment(record('Room/+2+1/+0+1/+0+1',3)), { scriptPubKey: { hex: script(record('Room/+2+1/+0+1/+0+1', 3)) } }] }] }]);
  const history = await f.adapter.history(key); assert.equal(history.entries.length, 1); assert.equal(history.entries[0].transaction.to, 'Room/+2+1/+0+1/+0+1');
  const controller = new AbortController(); controller.abort(); await assert.rejects(f.adapter.history(key, undefined, controller.signal));
  const missing = fixture(); missing.prune(); await missing.adapter.connect(); await assert.rejects(missing.adapter.history(key), /pruned required/);
});
test('persistent indexes resume without rescanning and corrupt caches rebuild', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-index-'));
  try {
    let f = fixture(directory); await f.adapter.connect(); await f.adapter.history(key);
    f = fixture(directory); await f.adapter.connect(); assert.equal((await f.adapter.history(key)).entries.length, 1);
    assert.equal(f.calls.filter(([method, params]) => method === 'getblock' && params[1] === 2).length, 0);
    await fs.writeFile(path.join(directory, genesis + '-0.json'), '{bad');
    f = fixture(directory); await f.adapter.connect(); assert.equal((await f.adapter.history(key)).entries.length, 1);
    assert.equal(f.calls.filter(([method, params]) => method === 'getblock' && params[1] === 2).length, 2);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
module.exports = { record, script, key, genesis };
test('RPC transport reads a cookie locally and checks HTTP and RPC errors', async () => {
  const http = require('node:http');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-rpc-'));
  const cookieFile = path.join(directory, '.cookie'); await fs.writeFile(cookieFile, '__cookie__:secret\n');
  let error = false; const requests = [];
  const server = http.createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    assert.equal(req.headers.authorization, 'Basic ' + Buffer.from('__cookie__:secret').toString('base64'));
    requests.push(JSON.parse(body)); res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(error ? { error: { code: -5, message: 'sensitive server text' } } : { result: 42 }));
  });
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    const adapter = new BitcoinAdapter({ rpcUrl: `http://127.0.0.1:${server.address().port}/`, cookieFile });
    assert.equal(await adapter.provider.rpc('getblockhash', [0]), 42);
    assert.deepEqual(requests[0].params, [0]); error = true;
    await assert.rejects(adapter.provider.rpc('getblockhash', [0]), error => !error.message.includes('sensitive') && /-5/.test(error.message));
  } finally { await new Promise(resolve => server.close(resolve)); await fs.rm(directory, { recursive: true, force: true }); }
});
test('fragmented histories complete atomically, restore, and roll back with their completion block', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-fragments-'));
  const memo = 'content-text: "' + 'Room 🏠'.repeat(400) + '";';
  const payloads = fragments({ chain: 'bitcoin', network: genesis, from: key,
    destination: Buffer.from('House/+0+2/+0+2/+0+2').toString('base64'), memo, nonce: 9, kind: 'record' });
  const output = payload => ({ scriptPubKey: { hex: script(payload) } });
  const blocks = [{ hash: genesis, height: 0, time: 100, tx: [] },
    { hash: hash(1), previousblockhash: genesis, height: 1, time: 101, tx: [{ vin, txid: hash(11), vout: payloads.slice(0, -1).flatMap(p => [payment(p), output(p)]) }] },
    { hash: hash(2), previousblockhash: hash(1), height: 2, time: 102, tx: [{ vin, txid: hash(12), vout: [payment(payloads.at(-1)), output(payloads.at(-1))] }] }];
  try {
    let f = fixture(directory); f.setBlocks(blocks); await f.adapter.connect();
    let history = await f.adapter.history(key);
    assert.equal(history.entries.length, 1); assert.equal(history.entries[0].height, 2);
    assert.equal(history.entries[0].transaction.memo, memo); assert.equal(history.entries[0].transaction.time, 102);
    f = fixture(directory); f.setBlocks(blocks); await f.adapter.connect();
    assert.equal((await f.adapter.history(key)).entries[0].transaction.memo, memo);
    assert.equal(f.calls.filter(([method, params]) => method === 'getblock' && params[1] === 2).length, 0);
    f.setBlocks(blocks.slice(0, 2)); assert.equal((await f.adapter.history(key)).entries.length, 0);
    f.setBlocks(blocks); assert.equal((await f.adapter.history(key)).entries.length, 1);
    // Rebuild an index with missing block positions.
    const file = path.join(directory, genesis + '-0.json');
    const saved = JSON.parse(await fs.readFile(file, 'utf8')); delete saved.nativeHeights;
    await fs.writeFile(file, JSON.stringify(saved));
    f = fixture(directory); f.setBlocks(blocks); await f.adapter.connect();
    assert.equal((await f.adapter.history(key)).entries.length, 1);
    assert.equal(f.calls.filter(([method, params]) => method === 'getblock' && params[1] === 2).length, 3);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
test('native outgoing history attributes each covering signer, including fragments and direct Base64 keys', async () => {
  const { createHash, createECDH } = require('node:crypto');
  const { nativeEntries } = require('./bitcoin-senders.cjs');
  const pub = () => { const ec = createECDH('secp256k1'); ec.generateKeys(); return ec.getPublicKey('hex', 'compressed'); };
  const a = pub(), b = pub(), c = pub();
  const input = (key, mode = '01') => ({
    prevout: { scriptPubKey: { hex: '0014' + createHash('ripemd160').update(createHash('sha256').update(Buffer.from(key, 'hex')).digest()).digest('hex') } },
    txinwitness: ['30' + '11'.repeat(70) + mode, key],
  });
  const adapter = chainAdapter('bitcoin');
  const value = { chain: 'bitcoin', network: genesis, kind: 'record', nonce: 1,
    destination: Buffer.from('Card/+0+1/+0+1/+0+1').toString('base64'), memo: 'content-kind: text; content-text: ' + 'Hello'.repeat(800) };
  const parts = fragments(value);
  assert(parts.length > 1);
  const direct = 'Example'.padEnd(27,'x') + '/+0+1/+0+1/+0+10=';
  assert.equal(Buffer.from(direct, 'base64').toString('base64'), direct);
  const tx = { txid: hash(23), vin: [input(a), input(a), input(b), input(c,'02')],
    vout: [...parts.flatMap(p => [payment(p), { scriptPubKey: { hex: script(p) } }]), { value: 0.000001, scriptPubKey: { hex: '5120' + Buffer.from(direct,'base64').toString('hex') } }] };
  const block = { hash: hash(1), previousblockhash: genesis, height: 1, time: 123, tx: [tx] };
  const f = fixture(); f.setBlocks([{ hash: genesis, height: 0, time: 100, tx: [] }, block]); await f.adapter.connect();
  for (const sender of [a,b]) {
    const history = await f.adapter.history(sender);
    assert.equal(history.entries.length, 2);
    assert.equal(history.entries[0].transaction.memo, value.memo);
    assert.equal(history.entries[1].transaction.to, direct.slice(0,-2));
  }
  assert.equal((await f.adapter.history(c)).entries.length, 0);
  tx.vin = [{ ...input(a), prevout: input(c).prevout }];
  assert.deepEqual(nativeEntries(block, f.adapter.identity), []);
  tx.vin = [{ prevout: { scriptPubKey: { hex: '5120' + a.slice(2) } }, txinwitness: ['11'.repeat(64)] }];
  assert.equal(nativeEntries(block, f.adapter.identity).length, parts.length + 1);
  f.setBlocks([{ hash: genesis, height: 0, time: 100, tx: [] }]);
  assert.equal((await f.adapter.history(a)).entries.length, 0);
});
test('only the recipient determines the path and credited value', () => {
  const { nativeEntries, recipient } = require('./bitcoin-senders.cjs');
  const read = vout => nativeEntries({ hash: hash(1), height: 1, time: 10, tx: [{ vin, txid: hash(2), vout }] }, { chain: 'bitcoin', genesis });
  const memo = { value: 0, scriptPubKey: { hex: script(record()) } };
  const path = 'Box/+0+1/+0+1/+0+1';
  const bytes = Buffer.from((path+'/').padEnd(27,'0')+'=', 'base64').toString('hex');
  for (const hex of ['76a914'+bytes+'88ac','a914'+bytes+'87','0014'+bytes]) {
    assert.equal(recipient(hex),path);
    const [entry] = read([{ value: 0.00000123, scriptPubKey: { hex } },memo]);
    assert.equal(entry.destination,path); assert.equal(entry.record.memo,''); assert.equal(entry.amount,123);
  }
  assert.deepEqual(read([memo]),[]);
  assert.deepEqual(read([{ value:1,scriptPubKey:{hex:'0014'+'ab'.repeat(20)} },memo]),[]);
  const [entry] = read([payment(record()),memo]);
  assert.equal(entry.record.memo,'geometry: cone; color: blue;');
  assert.equal(entry.amount,1234); assert.equal(entry.output,0);
  const defaults = record('Room/');
  assert.equal(read([payment(defaults),{scriptPubKey:{hex:script(defaults)}}])[0].destination,'Room/');
});

test('unsupported record kinds cannot trigger indexing or enter sender history', async () => {
  const { nativeOutput, nativeEntries } = require('./bitcoin-senders.cjs');
  const identity = { chain: 'bitcoin', genesis };
  const payload = record('invalid', 2, 'unknown');
  const hex = script(payload);
  assert.equal(decodeRecord(payload, identity), null);
  assert.equal(nativeOutput(hex, identity), false);
  const block = { hash: hash(1), height: 1, time: 101, tx: [
    { vin, txid: hash(11), vout: [{ scriptPubKey: { hex } }] }
  ] };
  assert.deepEqual(nativeEntries(block, identity), []);
  const blocks = [{ hash: genesis, height: 0, time: 100, tx: [] }, { ...block, previousblockhash: genesis }];
  const f = fixture();
  f.setBlocks(blocks);
  await f.adapter.connect();
  assert.deepEqual((await f.adapter.history(key)).entries, []);
  assert.ok(!f.calls.some(([method, args]) => method === 'getblock' && args[1] === 3));

  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-invalid-controls-'));
  try {
    const file = path.join(directory, genesis + '-0.json');
    await fs.writeFile(file, JSON.stringify({ nativeHeights: [1], hashes: [genesis, hash(1)] }));
    const cached = fixture(directory);
    cached.setBlocks(blocks);
    await cached.adapter.connect();
    assert.deepEqual((await cached.adapter.history(key)).entries, []);
    assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')).nativeHeights, []);
    assert.ok(!cached.calls.some(([method, args]) => method === 'getblock' && args[1] === 2));
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});

test('Bitcoin accepts only same-network tenant controls', () => {
  const { nativeOutput } = require('./bitcoin-senders.cjs');
  const identity = { chain: 'bitcoin', genesis };
  const control = memo => nativeOutput(script(encodeRecord({
    chain: 'bitcoin', network: genesis, kind: 'record', nonce: 1,
    destination: Buffer.from(key).toString('base64'), memo,
  })), identity);
  assert.equal(control('node: primary;'), true);
  assert.equal(control('node: secondary'), false);
  assert.equal(control('node: wss://other.invalid'), false);
});

test('CTNS accepts only the canonical record fields', () => {
  const identity = { chain: 'bitcoin', genesis };
  const fields = { chain: 'bitcoin', network: genesis, kind: 'record', destination: Buffer.from('Box/').toString('base64'), memo: 'color: red;', nonce: 1 };
  const payload = value => Buffer.from('CTNS\0' + JSON.stringify(value));
  assert.deepEqual(decodeRecord(payload(fields), identity).record, fields);
  assert.equal(decodeRecord(payload({ ...fields, extra: true }), identity), null);
});
