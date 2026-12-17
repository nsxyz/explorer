import { createRequire } from 'node:module';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import type { NodeHistory } from './NetworkControls';
import { networkSource } from './networkSource';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';

const load = createRequire(import.meta.url);
const { ChainService } = load('../../desktop/chain-service.cjs');
const { createRegistry } = load('../../desktop/chains/registry.cjs');
const { chainAdapter, supportedChains } = load('../../desktop/chains/index.cjs');
const { sceneHistory } = load('../../desktop/chains/scene-history.cjs');
const { decodeNativeRecord } = load('../../desktop/chains/native-records.cjs');
const { fragments } = load('../../tests/native-fixtures.cjs');

const identity = { chain: 'synthetic', network: 'lab', genesis: 'Lab-dev.2', name: 'Fixture' };
const currency = { symbol: 'LAB', unit: 'grain', decimals: 27 };
const status = { height: 10, tip: 'block-ten', peers: 1 };
const primary = Buffer.alloc(24, 1).toString('base64');
// Valid Base64 that also looks like hexadecimal text.
const tenant = 'ab'.repeat(32);
const amount = '9007199254740993123456789';

function history(key: string) {
  const common = { chain: identity.chain, network: identity.genesis, nonce: 1 };
  const row = (destination: string, memo: string) => ({
    tenant: destination === tenant, destination, record: { ...common, destination, memo, kind: 'record', from: key },
  });
  const parts = fragments({ ...common, destination: Buffer.from('Room/').toString('base64'), memo: 'color: green;' }, 7);
  const rows = key === primary ? [
    ...parts.map((payload: Buffer) => {
      const decoded = decodeNativeRecord(payload, identity);
      return { ...decoded, record: { ...decoded.record, from: key } };
    }),
    row('Room/', 'xyz: +0+4/+0+4/+0+4'), row(tenant, 'node: primary'), row(tenant, 'node: primary'),
  ] : [
    row('Room/', 'color: red;'), row('Room/Chair/', 'xyz: +0+1/+0+1/+0+1; roughness: 0.25;'),
    row('Room/Chair/+1+1/+0+1/+0+1', ''),
  ];
  return sceneHistory(identity, key, status, rows.map((value, index) => ({
    ...value, amount, block: 'block-one', height: 1, index: Math.floor(index / 2), time: 200 - index, txid: 'tx-' + Math.floor(index / 2), output: index % 2,
  })).reverse());
}

const synthetic = {
  currency, settings: () => ({}), ui: { label: 'Synthetic', fields: [] },
  validateNetwork: (value: typeof identity) => value.genesis === identity.genesis,
  normalizeSender(value: string) {
    if (value === 'lab:author') return primary;
    if (value === primary || value === tenant) return value;
    throw Error('Invalid lab address');
  },
  create: () => ({
    connect: async () => identity, status: async () => status, history, close: async () => {},
    capabilities: { history: true },
  }),
};

it('registers a third chain through exact fragment sums, xyz mapping and inheritance', async () => {
  const registry = createRegistry({
    ...Object.fromEntries(supportedChains.map((chain: string) => [chain, chainAdapter(chain)])), synthetic,
  });
  const directory = await mkdtemp(join(tmpdir(), 'viewer-adapter-'));
  const service = new ChainService(directory, registry);
  try {
    await service.initialize();
    await service.configure({}, 'synthetic');
    await expect(service.history('studio', undefined, true)).rejects.toThrow('Invalid lab address');
    const root = await service.history('lab:author');
    expect(root.currency).toEqual(currency);
    expect(root.entries[0].transaction.amount).toBe((2n * BigInt(amount)).toString());
    const [reference] = networkSource(root).tenantKeys;
    expect(reference).toEqual({ publicKey: tenant });
    const child = await service.history(reference.publicKey, { chain: root.chain, network: root.network, tip: root.tip });
    const streams = [{ reference, history: child }];
    const snapshot = networkSource(root, streams);
    expect(snapshot.streams).toHaveLength(1);
    expect(snapshot.streams[0].declarations).toContain('Room/Chair/+1+1');
    expect((root.entries as NodeHistory['entries']).map(entry => entry.transaction.time)).toEqual([199, 198, 197, 196]);
    const doc = createSpatialDocument(snapshot.source);
    expect(doc.diagnostics).toEqual([]);
    const chairs = doc.renderNodes.filter(node => node.namespacePath === 'Room/Chair/');
    expect(chairs).toHaveLength(1);
    expect(chairs[0].material.color).toBe('green');
    expect(chairs[0].material.roughness).toBe(0.25);
    expect(chairs[0].box.source).toBe('+1+1/+0+1/+0+1');
    await expect(service.history(primary, { chain: 'synthetic', network: root.network, tip: 'stale' })).rejects.toThrow(/tip/);
  } finally {
    await service.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
