import { expect, it } from 'vitest';
import { networkSource } from './networkSource';
import type { NodeHistory } from './NetworkControls';
import { createSpatialDocument } from '../viewer/model/createSpatialDocument';
it('renders padded key declarations in ledger order and excludes incoming authorship', () => {
  const key = Buffer.alloc(32, 1).toString('base64');
  const path = 'Box/+0+1/+0+1/+0+1';
  const destination = path + '/' + '0'.repeat(42 - path.length) + '=';
  expect(Buffer.from(destination, 'base64').toString('base64')).toBe(destination);
  const history: NodeHistory = { key, tip: 'tip', height: 3, peers: 1, entries: [
    { id: 'a', block: 'a', height: 1, index: 1, transaction: { recipientKind: 'spatial', from: key, to: destination, memo: 'color: red', amount: 1, fee: 1, time: 100 } },
    { id: 'b', block: 'b', height: 2, index: 1, transaction: { recipientKind: 'spatial', from: key, to: destination, memo: 'color: blue', amount: 1, fee: 1, time: 1 } },
    { id: 'c', block: 'c', height: 3, index: 1, transaction: { recipientKind: 'spatial', from: 'other', to: key, memo: 'color: green', amount: 1, fee: 1, time: 0 } },
  ] };
  const result = networkSource(history);
  expect(result.source.indexOf('red')).toBeLessThan(result.source.indexOf('blue'));
  expect(result.source).not.toContain('green');
  expect(createSpatialDocument(result.source).diagnostics).toEqual([]);
});

it.each([20, 32])('protects the primary environment with %i-byte tenant identities', size => {
  const key = Buffer.alloc(size, 1).toString('base64'), tenantKey = Buffer.alloc(size, 2).toString('base64');
  const make = (owner: string, declarations: [string, string][]): NodeHistory => ({ network: 'network', key: owner, tip: 'tip', height: 4, peers: 1, entries: declarations.map(([to, memo], index) => ({ id: String(index), block: 'block', height: 1, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: owner, to, memo, amount: 1, fee: 1, time: 1 } })) });
  const root = make(key, [['Room/', 'color: white'], ['Room/+0+4/+0+4/+0+4', ''], ['Room/Fixed/+0+1/+0+1/+0+1', 'color: green'], [tenantKey, 'node: primary']]);
  const tenant = make(tenantKey, [['Room/', 'color: red'], ['Room/Fixed/+1+1/+0+1/+0+1', 'color: red'], ['Room/Chair/+2+1/+0+1/+0+1', 'color: blue']]);
  const ref = networkSource(root).tenantKeys[0];
  const result = networkSource(root, [{ reference: ref, history: tenant }]);
  expect(result.source).toContain('color: blue'); expect(result.source).not.toContain('color: red');
  expect(createSpatialDocument(result.source).diagnostics).toEqual([]);
  expect(() => networkSource(root, [{ reference: ref, history: { ...tenant, tip: 'changed' } }])).toThrow(/tip changed/);
});
it('keeps content cards and deduplicates equivalent tenant identities', () => {
  const key = Buffer.alloc(32, 1).toString('base64'), tenantKey = Buffer.alloc(32, 2).toString('base64');
  const entries = [[tenantKey, 'node: primary'], [tenantKey, 'node: primary'], ['Card/+0+1/+0+1/+0+1', 'Hello world'], ['Web/+1+1/+0+1/+0+1', 'https://example.com']].map(([to, memo], index) => ({ id: String(index), block: 'b', height: index, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: key, to, memo, time: 100 - index, amount: 1, fee: 1 } }));
  const result = networkSource({ key, tip: 'tip', height: 4, peers: 1, entries });
  expect(result.tenantKeys).toEqual([{ publicKey: tenantKey }]);
  const doc = createSpatialDocument(result.source);
  expect(doc.diagnostics).toEqual([]); expect(doc.renderNodes.map(n => n.content?.kind)).toEqual(['text', 'url']);
});
it('ignores all self-references', () => {
  const key = Buffer.alloc(32, 1).toString('base64');
  const history: NodeHistory = { key, tip: 'tip', height: 1, peers: 1, entries: [{ id: 'a', block: 'a', height: 1, index: 1, transaction: { recipientKind: 'tenant', from: key, to: key, memo: 'node: remote.example/chain', time: 1, amount: 1, fee: 1 } }] };
  expect(networkSource(history).tenantKeys).toEqual([]);
  history.entries[0].transaction.memo = 'node: primary';
  expect(networkSource(history).tenantKeys).toEqual([]);
});

it('large properties preserve namespace merging, historical refs and tenant inheritance', () => {
  const key = Buffer.alloc(32, 1).toString('base64'), tenantKey = Buffer.alloc(32, 2).toString('base64');
  const make = (owner: string, declarations: [string, string][]): NodeHistory => ({ network: 'network', key: owner, tip: 'tip', height: 10, peers: 1,
    entries: declarations.map(([to, memo], index) => ({ id: String(index), block: 'block', height: index, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: owner, to, memo, amount: 0, fee: 0, time: index } })) });
  const large = ' '.repeat(70000);
  const root = make(key, [
    ['Style/', `color: red; roughness: 0.2;${large}`],
    ['Early/+0+1/+0+1/+0+1', 'ref: Style/'],
    ['Style/', `color: blue;${large}`],
    ['Late/+2+1/+0+1/+0+1', 'ref: Style/'],
    ['Room/', `color: green;${large}`],
    ['Room/+0+4/+0+4/+0+4', ''],
    [tenantKey, 'node: primary'],
  ]);
  const tenant = make(tenantKey, [
    ['Room/', 'color: pink'],
    ['Room/Chair/+0+1/+0+1/+0+1', ''],
    ['Room/Chair/+1+1/+0+1/+0+1', ''],
  ]);
  const reference = networkSource(root).tenantKeys[0];
  for (const frames of [2, 3]) {
    const mapped = networkSource(root, [{ reference, history: { ...tenant, entries: tenant.entries.slice(0, frames) } }]);
    const doc = createSpatialDocument(mapped.source);
    expect(doc.diagnostics).toEqual([]);
    const early = doc.renderNodes.find(node => node.namespacePath === 'Early/');
    const late = doc.renderNodes.find(node => node.namespacePath === 'Late/');
    expect(early?.material.color).toBe('red'); expect(early?.material.roughness).toBe(0.2);
    expect(late?.material.color).toBe('blue'); expect(late?.material.roughness).toBe(0.2);
    const chairs = doc.renderNodes.filter(node => node.namespacePath === 'Room/Chair/');
    expect(chairs).toHaveLength(1); expect(chairs[0].material.color).toBe('green');
    expect(chairs[0].box.source).toBe(frames === 2 ? '+0+1/+0+1/+0+1' : '+1+1/+0+1/+0+1');
  }
});

it('large Unicode content survives history composition and content inheritance without truncation', () => {
  const key = Buffer.alloc(32, 1).toString('base64'), text = 'Planète 🪐 '.repeat(3000);
  const entries = [['Poster/', `content-kind: text; content-text-uri: ${encodeURIComponent(text)}`], ['Card/+0+1/+0+1/+0+1', 'ref: Poster/']].map(([to, memo], index) => ({ id: String(index), block: 'b', height: index, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: key, to, memo, time: index, amount: 0, fee: 0 } }));
  const mapped = networkSource({ key, tip: 'tip', height: 2, peers: 1, entries });
  const document = createSpatialDocument(mapped.source);
  expect(document.diagnostics).toEqual([]); expect(document.renderNodes).toHaveLength(1);
  const content = document.renderNodes[0].content;
  expect(content?.kind === 'text' ? content.text : undefined).toBe(text);
});

it('keeps dependent body and content patches as DSL in transaction history', () => {
  const key = Buffer.alloc(32, 1).toString('base64');
  const declarations = [
    ['Block/+0+1/+0+1/+0+1', 'body: rigid; mass: 1; color: blue'],
    ['Block/+2+1/+0+1/+0+1', 'mass: 2'],
    ['Card/+0+1/+0+1/+0+1', 'content-kind: text; content-text: Before'],
    ['Card/+0+1/+0+1/+0+1', 'content-text: After'],
  ];
  const entries = declarations.map(([to, memo], index) => ({ id: String(index), block: 'b', height: index, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: key, to, memo, time: index, amount: 0, fee: 0 } }));
  const result = networkSource({ key, tip: 'tip', height: 4, peers: 1, entries });
  expect(result.skipped).toBe(0); expect(result.source).toContain('"mass: 2"');
  const doc = createSpatialDocument(result.source);
  expect(doc.diagnostics).toEqual([]); expect(doc.physics?.bodies).toHaveLength(1); expect(doc.physics?.bodies[0].mass).toBe(2);
  expect(doc.renderNodes.find(n => n.namespacePath === 'Card/')?.content).toMatchObject({ kind: 'text', text: 'After' });
});

it('merges within each tenant while blocking cross-owner patches', () => {
  const key = Buffer.alloc(32, 1).toString('base64'), tenant = Buffer.alloc(32, 2).toString('base64'), other = Buffer.alloc(32, 3).toString('base64');
  const make = (owner: string, declarations: string[][]): NodeHistory => ({ network: 'n', key: owner, tip: 'tip', height: 10, peers: 1,
    entries: declarations.map(([to, memo], index) => ({ id: String(index), block: 'b', height: index, index, transaction: { recipientKind: (memo === 'node: primary' ? 'tenant' as const : 'spatial' as const), from: owner, to, memo, time: index, amount: 0, fee: 0 } })) });
  const root = make(key, [['Room/', 'color: green'], ['Room/+0+4/+0+4/+0+4', ''], ['Room/Fixed/+0+1/+0+1/+0+1', 'color: white'], [tenant, 'node: primary'], [other, 'node: primary']]);
  const history = make(tenant, [['Room/', 'all: unset; color: red'], ['Room/Fixed/+2+1/+0+1/+0+1', 'roughness: 0.9'], ['Room/Chair/+0+1/+0+1/+0+1', 'color: blue; roughness: 0.2'], ['Room/Chair/+1+1/+0+1/+0+1', 'metalness: 0.4'], ['Room/Chair/+1+1/+0+1/+0+1', 'color: unset']]);
  const conflicting = make(other, [['Room/Chair/+3+1/+0+1/+0+1', 'all: unset; color: red']]);
  const refs = networkSource(root).tenantKeys;
  for (const frames of [4,5]) {
    const result = networkSource(root, [{ reference: refs[0], history: { ...history, entries: history.entries.slice(0,frames) } }, { reference: refs[1], history: conflicting }]);
    const doc = createSpatialDocument(result.source);
    expect(doc.diagnostics).toEqual([]);
    const chairs = doc.renderNodes.filter(n => n.namespacePath === 'Room/Chair/');
    expect(chairs).toHaveLength(1); expect(chairs[0].box.x).toBe(1);
    expect(chairs[0].material).toMatchObject({ color: frames === 4 ? 'blue' : 'green', roughness: 0.2, metalness: 0.4 });
    const fixed = doc.renderNodes.find(n => n.namespacePath === 'Room/Fixed/')!;
    expect(fixed.box.x).toBe(0); expect(fixed.material.roughness).toBeUndefined();
  }
});
it('does not combine local tenants from another chain with the same network and tip', () => {
  const key = Buffer.alloc(32, 1).toString('base64'), tenantKey = Buffer.alloc(32, 2).toString('base64');
  const primary: NodeHistory = { chain: 'alpha', network: 'same', key, tip: 'same-tip', height: 1, peers: 1, entries: [{ id: '1', block: '1', height: 1, index: 0, transaction: { recipientKind: 'tenant', from: key, to: tenantKey, memo: 'node: primary', time: 1, amount: 0, fee: 0 } }] };
  const reference = networkSource(primary).tenantKeys[0];
  const tenant = { ...primary, chain: 'beta', key: tenantKey, entries: [] };
  expect(() => networkSource(primary, [{ reference, history: tenant }])).toThrow(/network or tip/);
});
