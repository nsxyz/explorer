const { key } = require('../../tests/native-fixtures.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { createRegistry } = require('./registry.cjs');
const { ChainService } = require('../chain-service.cjs');
const genesis = 'a'.repeat(64);
const identity = chain => ({ chain, network: 'sandbox', genesis, name: `${chain} sandbox` });
function registration(chain, paths = []) {
  return {
    settings: (value = {}) => {
      if (value.rpcUrl || value.cookieFile) throw Error('Wrong adapter settings');
      return { endpoint: value.endpoint || `${chain}://local`, enabled: value.enabled ?? true };
    },
    normalizeSender: value => value === 'key' ? key : value,
    currency: { symbol: 'TEST', unit: 'tick', decimals: 4 },
    validateNetwork: value => value.network === 'sandbox',
    ui: { label: chain, connectionTitle: `${chain} connection`, fields: [{ key: 'endpoint', label: 'Endpoint', type: 'text' }, { key: 'enabled', label: 'Enabled', type: 'checkbox' }] },
    create: (config, directory) => {
      paths.push(directory);
      return {
        capabilities: { history: true },
        connect: async () => identity(chain),
        status: async () => ({ tip: 'id-tip', height: 2, peers: chain === 'alpha' ? 3 : 4 }),
        history: async key => ({ chain, key, network: genesis, tip: 'id-tip', entries: [] }),
        close: async () => {},
      };
    },
  };
}
const registry = createRegistry({ alpha: registration('alpha'), beta: registration('beta') });
test('registered adapter alone drives defaults, settings metadata, identity and session settings', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-generic-'));
  const service = new ChainService(directory, registry);
  try {
    await service.initialize(); assert.equal(service.definition.chain, 'alpha');
    const initial = await service.status(); assert.deepEqual(initial.supportedChains, ['alpha', 'beta']);
    assert.equal(initial.chains[1].fields[0].key, 'endpoint');
    await service.configure({ endpoint: 'beta://custom' }, 'beta');
    assert.equal(service.definition.chain, 'beta');
    assert.equal(service.config.endpoint, 'beta://custom');
    assert.equal(registry.nameService('beta'), undefined);
    await assert.rejects(service.history('key', { chain: 'alpha', network: genesis, tip: 'id-tip' }), /network or tip/);
    const restored = new ChainService(directory, registry); await restored.initialize();
    assert.equal(restored.definition.chain, 'alpha');
    await restored.stop();
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});
test('same network identifier on different chains cannot collide in status or cache paths', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-isolation-')), paths = [];
  const local = createRegistry({ alpha: registration('alpha', paths), beta: registration('beta', paths) });
  const service = new ChainService(directory, local);
  try {
    await service.configure({}, 'alpha'); await service.configure({}, 'beta');
    const status = await service.status();
    assert.equal(status.network.chain, 'beta'); assert.equal(status.peers, 4);
    assert(paths.includes(path.join(directory, 'index', 'alpha'))); assert(paths.includes(path.join(directory, 'index', 'beta')));
    await service.configure({}, 'alpha'); assert.equal((await service.status()).peers, 3);
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});
test('invalid registry entries fail at registration', () => {
  assert.throws(() => createRegistry({}), /at least one/);
  assert.throws(() => createRegistry({ '../bad': registration('bad') }), /identifier/);
  assert.throws(() => createRegistry({ alpha: { ...registration('alpha'), validateNetwork: undefined } }), /validateNetwork/);
});
test('switching adapters cancels an in-flight history and rejects cross-chain connection identities', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-switch-'));
  const base = registration('alpha');
  let started;
  const reading = new Promise(resolve => { started = resolve; });
  const local = createRegistry({ alpha: { ...base, create: (...args) => ({ ...base.create(...args), history: async (_key, _expected, signal) => {
    started(); return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(Error('cancelled')), { once: true }));
  } }) }, beta: registration('beta'), wrong: { ...registration('wrong'), create: registration('beta').create } });
  const service = new ChainService(directory, local);
  try {
    await service.configure({}, 'alpha');
    const read = service.history('key'); const rejected = assert.rejects(read, /cancelled|Network changed/);
    await reading; await service.configure({}, 'beta'); await rejected;
    await assert.rejects(service.configure({}, 'wrong'), /different network/);
    assert.equal(service.definition.chain, 'beta'); assert.equal((await service.status()).state, 'running');
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});

test('optional external resolution is scoped to typed queries on the selected network', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-resolver-'));
  const calls = [];
  const serviceAdapter = {
    matches: value => value.endsWith('.example'),
    resolve: async (value, scope, signal) => {
      calls.push(value);
      assert.deepEqual(scope, { chain: 'alpha', network: 'sandbox', genesis });
      signal.throwIfAborted();
      if (value === 'missing.example') return null;
      if (value === 'offline.example') throw Error('unavailable');
      return { chain: value === 'wrong.example' ? 'beta' : scope.chain,
        network: value === 'stale.example' ? 'other' : scope.genesis,
        sender: value === 'bad.example' ? '!' : key };
    },
  };
  const adapters = { alpha: registration('alpha'), beta: registration('beta') };
  assert.throws(() => createRegistry(adapters, { alpha: {} }), /Invalid name service/);
  assert.throws(() => createRegistry(adapters, { other: serviceAdapter }), /Invalid name service/);
  const service = new ChainService(directory, createRegistry(adapters, { alpha: serviceAdapter }));
  const lookup = value => service.history(value, undefined, true);
  try {
    await service.configure({}, 'alpha');
    assert.equal((await lookup(key)).key, key);
    await assert.rejects(lookup('!'), /Invalid scene/);
    await assert.rejects(service.history('room.example'), /Invalid scene/);
    await assert.rejects(service.history('room.example', { chain: 'alpha', network: genesis, tip: 'id-tip' }, true), /Invalid scene/);
    assert.deepEqual(calls, []);
    assert.equal((await lookup('room.example')).key, key);
    await assert.rejects(lookup('missing.example'), /No matching sender/);
    await assert.rejects(lookup('wrong.example'), /different network/);
    await assert.rejects(lookup('stale.example'), /different network/);
    await assert.rejects(lookup('bad.example'), /Invalid scene/);
    await assert.rejects(lookup('offline.example'), /unavailable/);
    await service.configure({}, 'beta');
    await assert.rejects(lookup('room.example'), /Invalid scene/);
    assert.equal(calls.length, 6);
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});

test('switching networks cancels external resolution before any sender history is read', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-resolver-cancel-'));
  const base = registration('alpha');
  let ready, reads = 0;
  const started = new Promise(resolve => { ready = resolve; });
  const registry = createRegistry({
    alpha: { ...base, create: (...args) => ({ ...base.create(...args), history: () => { reads++; } }) },
    beta: registration('beta'),
  }, { alpha: { matches: () => true, resolve: (_, scope, signal) => new Promise(resolve => {
    ready();
    signal.addEventListener('abort', () => resolve({ chain: scope.chain, network: scope.genesis, sender: key }), { once: true });
  }) } });
  const service = new ChainService(directory, registry);
  try {
    await service.configure({}, 'alpha');
    const rejected = assert.rejects(service.history('room.example', undefined, true), /abort/i);
    await started;
    await service.configure({}, 'beta');
    await rejected;
    assert.equal(reads, 0);
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});

test('the service rejects ambiguous positions and reused IDs from an independent adapter', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-order-'));
  const base = registration('third');
  const first = { height: 1, index: 1, output: 0, id: 'first' };
  const next = { height: 2, index: 0, output: 0, id: 'second' };
  let entries = [first, next];
  const third = { ...base, create: (...args) => ({
    ...base.create(...args),
    history: async key => ({ chain: 'third', key, network: genesis, tip: 'id-tip', entries }),
  }) };
  const service = new ChainService(directory, createRegistry({ third }));
  try {
    await service.configure({}, 'third');
    assert.deepEqual((await service.history(key)).entries, entries);
    for (entries of [[next, first], [first, { ...first, id: 'other' }], [{ ...first, output: -1 }]]) {
      await assert.rejects(service.history(key), /positions/);
    }
    entries = [first, { ...next, id: first.id }];
    await assert.rejects(service.history(key), /unique record IDs/);
  } finally { await service.stop(); await fs.rm(directory, { recursive: true, force: true }); }
});
