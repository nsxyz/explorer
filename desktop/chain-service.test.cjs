const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises'); const os = require('node:os'); const path = require('node:path');
const { ChainService } = require('./chain-service.cjs');
const { settings } = require('./chains/bitcoin.cjs');
const identity = { chain: 'bitcoin', network: 'regtest', genesis: 'a'.repeat(64), name: 'Bitcoin regtest' };
const { createRegistry } = require('./chains/registry.cjs');
const registry = createRegistry({ bitcoin: { ...require('./chains/bitcoin-registration.cjs'), settings, create: () => ({ capabilities: { history: true }, connect: async () => identity, status: async () => ({ tip: 'b'.repeat(64), height: 1, peers: 0 }), close: async () => {}, history: async key => ({ key, entries: [] }) }) } });
test('connections are session-only', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-service-'));
  try {
    const service = new ChainService(directory, registry); await service.initialize();
    assert.equal((await service.status()).state, 'idle');
    await service.configure({ rpcUrl: 'http://localhost:18443/' });
    assert.equal((await service.status()).network.chain, 'bitcoin');
    assert.deepEqual(await fs.readdir(directory), []);
    const restored = new ChainService(directory, registry); await restored.initialize(); assert.equal((await restored.status()).state, 'idle');
    await restored.stop(); await service.stop();
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
