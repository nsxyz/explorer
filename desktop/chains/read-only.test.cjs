const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const { CoreProvider } = require('./bitcoin-core.cjs');
const { readOnlyGet } = require('./read-only-http.cjs');

test('Core denies unknown methods before cookie access or transport', async () => {
  const calls = [];
  const core = new CoreProvider({}, '.', method => calls.push(method));
  for (const method of ['sendrawtransaction', 'stop', 'signmessage', 'getwalletinfo', 'getblock ', { toJSON: () => 'getblock' }]) {
    await assert.rejects(core.rpc(method), /read-only allowlist/);
  }
  await assert.rejects(new CoreProvider({ cookieFile: '/missing' }, '.').rpc('stop'), /read-only allowlist/);
  await core.rpc('getblock');
  assert.deepEqual(calls, ['getblock']);
});

test('hosted reads pin the API, omit credentials, reject redirects and enforce cancellation and size', async () => {
  const calls = [];
  const get = (route, signal, limit = 1) => readOnlyGet(async (url, options) => {
    calls.push(url);
    assert.equal(options.method, 'GET');
    assert.equal(options.body, undefined);
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    return new Response('[]');
  }, 'fixture.invalid', route, signal, limit);
  for (const route of ['//other.invalid/api/', '../admin', 'https://user@fixture.invalid/api/', 'http://fixture.invalid/api/']) {
    await assert.rejects(get(route), /Invalid history/);
  }
  await assert.rejects(get('blocks', AbortSignal.abort()), /abort/i);
  assert.deepEqual(calls, []);
  await assert.rejects(get('blocks', undefined, 0), /too large/);
  assert.deepEqual(await get('blocks'), []);
  assert.equal(calls.at(-1), 'https://fixture.invalid/api/blocks');
});

// Review tripwire for new transports. Adapters are trusted application code.
test('chain modules keep transport calls inside reviewed boundaries', () => {
  for (const file of readdirSync(__dirname, { recursive: true })) {
    if (!file.endsWith('.cjs') || file.endsWith('.test.cjs')) continue;
    const source = readFileSync(path.join(__dirname, file), 'utf8');
    assert.doesNotMatch(source, /\b(?:sendrawtransaction|eth_sendTransaction|eth_sendRawTransaction|signrawtransactionwithwallet|createWallet|broadcastTransaction)\b/i, file);
    if (['bitcoin-core.cjs', 'read-only-http.cjs'].includes(file)) continue;
    assert.doesNotMatch(source, /\b(?:fetch|WebSocket|XMLHttpRequest|this\.request)\s*\(|require\(['"](?:node:)?(?:https?|net|tls|undici|ws)['"]\)/, file);
  }
});
