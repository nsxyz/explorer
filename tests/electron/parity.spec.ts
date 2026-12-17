import { _electron as electron, expect, test } from '@playwright/test';
import path from 'node:path';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';

test('native draft supports editing, tours and physics', async () => {
  const initial = '"Box/+0+1/+0+1/+0+1":"color: orange"\n"View/+2+1/+1+1/+2+1":"view-point: true"';
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', error => { errors.push(error.message); console.log('renderer error', error.message); });
    page.on('console', message => { if (message.type() === 'error') console.log('renderer console', message.text()); });
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.locator('.nsxyzdsl-editor textarea').fill(initial);
    await page.getByRole('button', { name: 'Close workspace and return to viewer mode' }).click();
    await page.getByRole('button', { name: /Start tour/ }).click();
    await expect(page.getByRole('button', { name: 'Exit tour', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Exit tour', exact: true }).click();
    await page.keyboard.press('F12');
    const source = page.locator('.nsxyzdsl-editor textarea');
    await expect(source).toHaveValue(/color: orange/);
    await source.fill('"Experiment/+0+4/+0+4/+0+4":"gravity: 0,0,0"\n"Experiment/Block/+0+1/+0+1/+0+1":"body: rigid; mass: 2; color: cyan"');
    await expect(page.getByRole('button', { name: 'Step', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Step', exact: true }).click();
    await expect(page.locator('output')).not.toHaveText('0.00 s');
    await page.getByRole('tab', { name: 'Objects', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Spatial declaration tree' })).toBeVisible();
    await page.getByRole('button', { name: 'Block box · line 2', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Object properties' })).toContainText('Block');
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Source', exact: true }).click();
    await page.screenshot({ path: 'test-results/native-shared-editor.png' });
    const header = await page.locator('.browser-toolbar').boundingBox();
    const viewport = await page.locator('.scene-viewport').boundingBox();
    expect(viewport!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    await expect(page.locator('canvas')).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await app.close(); }
});

test('native ledger history composes tenant objects with the primary scene', async () => {
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await expect(page.locator('canvas')).toBeVisible();
    const key = Buffer.alloc(32, 1).toString('base64'), tenant = Buffer.alloc(32, 2).toString('base64');
    await app.evaluate(({ ipcMain }, { key, tenant }) => {
      const config = { provider: 'fixture' };
      const status = { state: 'running', height: 10, tip: 'tip', peers: 1, config, network: { name: 'Test', genesis: 'a'.repeat(64) }, logs: [] };
      const histories = new Map<string, unknown>();
      for (const [owner, declarations] of [[key, [['Room/', 'color: white'], ['Room/+0+4/+0+4/+0+4', ''], [tenant, 'node: primary']]], [tenant, [['Room/Chair/+0+1/+0+1/+0+1', 'color: blue'], ['Room/Chair/+1+1/+0+1/+0+1', 'color: red'], ['Room/Chair/+2+1/+0+1/+0+1', 'color: green']]]] as [string, string[][]][]) {
        histories.set(owner, { network: status.network.genesis, key: owner, tip: 'tip', height: 10, peers: 1, entries: declarations.map(([to, memo], index) => ({ id: `${owner}:${index}`, block: 'block', height: index + 1, index, transaction: { recipientKind: to === tenant ? "tenant" : "spatial", from: owner, to, memo, amount: 1, fee: 1, time: [200, 190, 1100][index] } })) });
      }
      ipcMain.removeHandler('viewer:node-status'); ipcMain.handle('viewer:node-status', () => status);
      ipcMain.removeHandler('viewer:node-history'); ipcMain.handle('viewer:node-history', (_event, key) => histories.get(key));
    }, { key, tenant });
    await page.getByRole('button', { name: 'Remote scene' }).click();
    await page.getByRole('textbox', { name: 'Sender address or public key', exact: true }).fill(key);
    await page.getByRole('button', { name: 'Load or refresh scene', exact: true }).click();
    await expect(page.locator('.network-message[role=status]')).toContainText('Loaded scene with 1 tenant keys');
    await page.keyboard.press('F12');
    await expect(page.getByRole('tab')).toHaveText(['Objects', 'Source', 'Problems']);
    const primary = page.getByRole('textbox', { name: 'Spatial declarations', exact: true });
    const original = await primary.inputValue();
    expect(original).toContain('Room/');
    expect(original).not.toContain('Chair');
    await primary.fill(original.replace('white', 'yellow'));
    await expect(page.getByRole('button', { name: 'Reset to remote' })).toBeEnabled();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Reset to remote' }).click();
    await expect(primary).toHaveValue(original);
    await page.getByRole('tab', { name: 'Objects', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Spatial declaration tree' })).toContainText('Chair');
    await page.getByRole('button', { name: 'History dates', exact: true }).click();
    await expect(page.locator('.scene-dialog')).toContainText('History dates (UTC)');
    await page.keyboard.press('Escape');
    await expect(page.locator('.scene-tab')).toContainText(key);
    expect(errors).toEqual([]);
  } finally { await app.close(); }
});

for (const [chain, provider] of [['bitcoin', 'blockstream.info'], ['ethereum', 'eth.blockscout.com']]) {
  test(`hosted ${chain} settings show read-only history without local diagnostics`, async () => {
    const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
    try {
      const page = await app.firstWindow();
      await expect(page.locator('canvas')).toBeVisible();
      await app.evaluate(({ ipcMain }, { chain, provider }) => {
        const network = { chain, name: chain + ' mainnet', genesis: 'a'.repeat(64) };
        const metrics = { hosted: true, provider, observedAt: Date.now(), peers: 0 };
        ipcMain.removeHandler('viewer:node-status');
        ipcMain.handle('viewer:node-status', () => ({
          ...metrics, state: 'running', network,
          height: 501, config: { provider }, capabilities: { history: true },
          chains: [{ chain, label: chain, fields: [], defaults: {} }],
        }));
      }, { chain, provider });
      await page.getByRole('button', { name: 'Remote scene' }).click();
      await expect(page.locator('.network-chip')).toContainText(chain + ' mainnet');
      await page.getByRole('button', { name: 'Settings', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Settings' });
      await expect(dialog.locator('.settings-footer')).toContainText(provider);
      await expect(dialog.getByRole('navigation')).toHaveCount(0);
    } finally { await app.close(); }
  });
}

for (const mode of ['single', 'fragmented', 'fragmented xyz']) test(`Bitcoin Core native ${mode} records feed the unchanged scene renderer`, async () => {
  const fragmented = mode !== 'single';
  const memoBox = mode === 'fragmented xyz';
  const destination = memoBox ? 'House/Room/Item/' : 'House/Room/Item/+0+2/+0+1/+0+1';
  const { createServer } = await import('node:http');
  const { createRequire } = await import('node:module');
  const { record, fragments, payment } = createRequire(import.meta.url)('../native-fixtures.cjs');
  const sender = '02' + '79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798';
  const vin = [{ prevout: { scriptPubKey: { hex: '5120' + sender.slice(2) } }, txinwitness: ['11'.repeat(64)] }];
  const key = Buffer.from(sender,'hex').toString('base64');
  const genesis = '0'.repeat(64), tip = '1'.repeat(64);
  const memo = fragmented ? (memoBox ? 'xyz: +0+2/+0+1/+0+1; ' : '') + 'geometry: cone; color: blue; content-kind: text; content-text: ' + 'Hello'.repeat(500) : 'geometry: cone; color: blue;' + ' '.repeat(70000);
  const input = { chain: 'bitcoin', network: genesis, kind: 'record',
    destination: Buffer.from(destination).toString('base64'), memo, nonce: 1 };
  const payloads: Buffer[] = fragmented ? fragments(input, memoBox ? 128 : 400) : [record(input)];
  const scripts = payloads.flatMap(data => {
    const size = Buffer.alloc(4); size.writeUInt32LE(data.length);
    return [payment(data), { scriptPubKey: { hex: Buffer.concat([Buffer.from([0x6a, 0x4e]), size, data]).toString('hex') } }];
  });
  const anchor = record({ chain: 'bitcoin', network: genesis, kind: 'record',  destination: Buffer.from('House/+0+4/+0+4/+0+4').toString('base64'), memo: '', nonce: 2 });
  const anchorSize = Buffer.alloc(2); anchorSize.writeUInt16LE(anchor.length);
  const anchorScript = Buffer.concat([Buffer.from([0x6a, 0x4d]), anchorSize, anchor]).toString('hex');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'bitcoin-parity-'));
  const cookieFile = path.join(directory, '.cookie'); await writeFile(cookieFile, '__cookie__:test');
  const server = createServer(async (request, response) => {
    let body = ''; for await (const chunk of request) body += chunk;
    const { method, params } = JSON.parse(body);
    if (request.headers.authorization !== 'Basic ' + Buffer.from('__cookie__:test').toString('base64')) { response.writeHead(401).end(); return; }
    const result = method === 'getblockchaininfo' ? { chain: 'regtest', blocks: 1, bestblockhash: tip, initialblockdownload: false, difficulty: 1 }
      : method === 'getblockhash' ? params[0] === 0 ? genesis : tip
      : method === 'getblock' ? params[0] === genesis ? { hash: genesis, height: 0, time: 100, tx: [] }
        : { hash: tip, previousblockhash: genesis, height: 1, time: 101, tx: [{ txid: '2'.repeat(64), vin, vout: [payment(anchor), { scriptPubKey: { hex: anchorScript } }, ...scripts] }] }
      : 2;
    response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ result }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    await expect(page.locator('canvas')).toBeVisible();
    await page.getByRole('button', { name: 'Remote scene' }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByText(/Use an archival node/)).toHaveCount(0);
    await page.getByLabel('History provider').selectOption('core');
    await expect(page.getByText(/Use an archival node/)).toBeVisible();
    await page.getByRole('textbox', { name: 'Bitcoin Core RPC URL' }).fill(`http://127.0.0.1:${port}/`);
    await page.getByRole('textbox', { name: 'Bitcoin Core cookie file' }).fill(cookieFile);
    await page.getByRole('button', { name: 'Connect to Bitcoin', exact: true }).click();
    await expect(page.locator('.network-chip')).toContainText('Bitcoin regtest');
    await expect(page.getByRole('dialog', { name: 'Settings' })).not.toBeVisible();
    const address = page.getByRole('textbox', { name: 'Sender address or public key', exact: true });
    await expect(address).toHaveAttribute('placeholder', 'Sender address or public key');
    if (!fragmented) {
      await address.fill('invalid-sender');
      await page.getByRole('button', { name: 'Load or refresh scene' }).click();
      await expect(page.locator('.network-message[role=status]')).toContainText('compressed Bitcoin sender public key');
    }
    await address.fill(key);
    await page.getByRole('button', { name: 'Load or refresh scene' }).click();
    await expect(page.locator('.network-message[role=status]')).toContainText('Loaded scene with 0 tenant keys. 0 invalid records skipped.');
    await expect(page.locator('.scene-tab')).toContainText(key);
    const history = await page.evaluate(async key => window.desktop.nodeHistory(key), key);
    expect(history.entries[1].transaction.to).toBe(destination);
    expect(history.entries).toHaveLength(2);
    expect(history.entries[1].transaction.memo).toBe(memo);
    if (fragmented) {
      expect(payloads.length).toBeGreaterThan(1);
      await page.keyboard.press('F12');
      await page.getByRole('tab', { name: 'Objects', exact: true }).click();
      await page.getByRole('button', { name: 'Item cone · line 2', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Object properties', exact: true }).getByLabel('Color', { exact: true })).toHaveValue('blue');
    }
    await expect(page.locator('canvas')).toBeVisible();
  } finally {
    await app.close(); await new Promise<void>(resolve => server.close(() => resolve())); await rm(directory, { recursive: true, force: true });
  }
});

for (const placement of ['path', 'xyz']) test(`native property composition with ${placement} survives inspector resets, export and paste`, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'composition-parity-'));
  const saved = path.join(directory, 'saved.nsxyz');
  const patch = placement === 'xyz' ? '"Chair/":"xyz: +2+1/+0+1/+0+1; metalness: 0.4"' : '"Chair/+2+1/+0+1/+0+1":"metalness: 0.4"';
  const initial = '"Chair/":"color: green"\n"Chair/+0+1/+0+1/+0+1":"color: blue; roughness: 0.2"\n' + patch;
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await expect(page.locator('canvas')).toBeVisible();
    await app.evaluate(({ dialog }, saved) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: saved });
    }, saved);
    await page.locator('.nsxyzdsl-editor textarea').fill(initial);
    await page.getByRole('tab', { name: 'Objects', exact: true }).click();
    const chair = page.getByRole('button', { name: 'Chair box · line 3', exact: true });
    await expect(chair).toHaveCount(1); await chair.click();
    const inspector = page.getByRole('region', { name: 'Object properties', exact: true });
    await expect(inspector.getByLabel('Color', { exact: true })).toHaveValue('blue');
    await expect(inspector.getByLabel('Roughness', { exact: true })).toHaveValue('0.2');
    await expect(inspector.getByLabel('Metalness', { exact: true })).toHaveValue('0.4');
    if (placement === 'xyz') {
      const x = inspector.getByLabel('Position X value');
      await x.fill('3');
      await x.press('Enter');
      await expect(x).toHaveValue('3');
    }
    await inspector.getByLabel('Color', { exact: true }).fill('');
    await expect(inspector.getByLabel('Color', { exact: true })).toHaveValue('green');
    await inspector.getByLabel('Roughness', { exact: true }).fill('0.7');
    await expect(inspector.getByLabel('Roughness', { exact: true })).toHaveValue('0.7');
    await page.getByRole('button', { name: 'Save as…', exact: true }).click();
    await expect(page.locator('.desktop-notice')).toHaveText('Saved.');
    const text = await readFile(saved, 'utf8');
    expect(text).toContain('color: unset'); expect(text).toContain('roughness: 0.7'); expect(text).toContain(placement === 'xyz' ? '"Chair/":"xyz: +3+1/+0+1/+0+1' : 'Chair/+2+1/+0+1/+0+1');
    await page.getByRole('tab', { name: 'Source', exact: true }).click();
    const editor = page.locator('.nsxyzdsl-editor textarea');
    await editor.fill('');
    await editor.fill(text);
    await page.getByRole('tab', { name: 'Objects', exact: true }).click();
    await expect(chair).toHaveCount(1); await chair.click();
    await expect(inspector.getByLabel('Color', { exact: true })).toHaveValue('green');
    await expect(inspector.getByLabel('Roughness', { exact: true })).toHaveValue('0.7');
    await expect(inspector.getByLabel('Metalness', { exact: true })).toHaveValue('0.4');
    expect(errors).toEqual([]);
  } finally { await app.close(); await rm(directory, { recursive: true, force: true }); }
});

test('startup displays the README block without connecting to a provider', async () => {
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const source = page.locator('.nsxyzdsl-editor textarea');
    const readme = await readFile(path.resolve('README.md'), 'utf8');
    const example = readme.split('## Your first object')[1].split('```nsxyzdsl')[1].split('```')[0].trim();
    await expect(page.getByRole('tab', { name: 'Source' })).toHaveAttribute('aria-selected', 'true');
    await expect(source).toHaveValue(example);
    const lookup = page.getByRole('textbox', { name: 'Sender address or public key' });
    await expect(lookup).toHaveCount(0);
    await page.keyboard.press('Control+l');
    await expect(lookup).toBeFocused();
    await page.getByRole('button', { name: 'Remote scene' }).click();
    await expect(lookup).toHaveCount(0);
    await expect(source).toHaveValue(example);
    const canvas = await page.locator('canvas').first().boundingBox();
    const editor = await source.boundingBox();
    expect(editor!.x + editor!.width).toBeLessThanOrEqual(canvas!.x);
    await page.getByRole('tab', { name: 'Objects', exact: true }).click();
    await expect(page.locator('.nsxyzdsl-tree-row').first()).toContainText('Block');
    expect(await page.evaluate(async () => (await window.desktop.nodeStatus()).state)).toBe('idle');
  } finally { await app.close(); }
});

test('workspace labels align and panels fit at default and minimum widths', async () => {
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    const divider = page.getByRole('separator', { name: 'Resize workspace panel' });
    const tab = (name: string) => page.getByRole('tab', { name, exact: true });
    for (const narrow of [false, true]) {
      if (narrow) await divider.press('Home');
      await tab('Source').click();
      const source = page.locator('.nsxyzdsl-editor textarea');
      await expect.poll(() => source.evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
      const examples = page.getByRole('region', { name: 'Examples' });
      expect((await examples.boundingBox())!.y).toBeGreaterThan((await source.boundingBox())!.y + (await source.boundingBox())!.height);
      const labels = page.locator('.draft-examples button :is(strong, small)');
      await expect(labels).toHaveCount(12);
      const offsets = await labels.evaluateAll(items => items.map(e => e.getBoundingClientRect().left));
      expect(Math.max(...offsets) - Math.min(...offsets)).toBeLessThan(1);
      await tab('Problems').click();
      await tab('Objects').click();
      const summary = page.locator('.nsxyzdsl-tree-node-summary');
      await summary.click();
      const indent = await summary.evaluate(e => e.querySelector('strong')!.getBoundingClientRect().left - e.getBoundingClientRect().left);
      expect(indent).toBeLessThan(1);
      const panels = page.locator('.drawer-tabs, .nsxyzdsl-tree-view, .selected-node-inspector');
      await expect.poll(() => panels.evaluateAll(items => items.map(e => e.scrollWidth - e.clientWidth))).toEqual([0, 0, 0]);
    }
  } finally { await app.close(); }
});

test('workspace examples open editable local drafts and respect unsaved changes', async () => {
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    await expect(page.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute('aria-pressed', 'true');
    const source = page.locator('.nsxyzdsl-editor textarea');
    await expect(page.locator('.draft-warning')).toContainText('unsuitable for production');
    await expect(page.locator('.draft-examples button')).toHaveCount(6);
    const requests: string[] = [];
    page.on('request', request => requests.push(request.url()));
    await page.getByRole('button', { name: /^Sculpture studio/ }).click();
    await expect(source).toHaveValue(/Studio\/Twist/);
    await expect(page.getByRole('button', { name: /Start tour.*3 view points/ })).toBeVisible();
    await expect.poll(() => requests.filter(url => url.endsWith('.glb')).sort()).toEqual([
      'nsxyz-explorer://viewer/studio/pendant.glb', 'nsxyz-explorer://viewer/studio/vessel.glb',
    ]);
    await expect(page.locator('footer')).toHaveCount(0);
    const article = 'https://en.wikipedia.org/wiki/Graphical_user_interface';
    const loadPage = page.getByRole('button', { name: 'Load page', exact: true });
    await expect(loadPage).toBeVisible();
    expect(requests.filter(url => /^https?:/.test(url))).toEqual([]);
    await page.route(article, route => route.fulfill({ contentType: 'text/html', body: '<h1>Graphical user interface</h1>' }));
    await page.getByRole('button', { name: /Start tour/ }).click();
    await page.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect(page.getByText('View point 3 / 3')).toBeVisible();
    await loadPage.click();
    const frame = page.locator('iframe[title="Content from en.wikipedia.org"]');
    await expect(frame).toHaveAttribute('src', article);
    await expect(frame.contentFrame().getByRole('heading')).toHaveText('Graphical user interface');
    await page.getByRole('button', { name: 'Unload', exact: true }).click();
    await expect(frame).toHaveCount(0);
    await page.getByRole('button', { name: 'Exit tour', exact: true }).click();
    await page.getByRole('button', { name: /^Deformations/ }).click();
    await expect(source).toHaveValue(/TwistedRing/);
    await expect(page.locator('.nsxyzdsl-editor small')).toContainText('work in progress');
    const draft = '"Custom/+0+1/+0+1/+0+1":"color: orange"';
    await source.fill(draft);
    await expect(page.locator('.scene-tab')).toContainText('•');
    page.once('dialog', dialog => dialog.dismiss());
    await page.getByRole('button', { name: /^Gravity/ }).click();
    await page.getByRole('tab', { name: 'Source' }).click();
    await expect(source).toHaveValue(draft);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: /^Gravity/ }).click();
    await expect(source).toHaveValue(/Experiment\/Heavy/);
    await page.getByRole('button', { name: 'Step', exact: true }).click();
    await expect(page.locator('output')).not.toHaveText('0.00 s');
    expect(await page.evaluate(async () => (await window.desktop.nodeStatus()).state)).toBe('idle');
  } finally { await app.close(); }
});

test('external asset choices apply once per origin across models and textures', async () => {
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    await page.locator('canvas').waitFor();
    await app.evaluate(({ dialog }) => {
      const replies = [1, 2];
      dialog.showMessageBox = async () => ({ response: replies.shift() ?? 1, checkboxChecked: false });
    });
    const results = await page.evaluate(async () => Promise.allSettled([
      window.desktop.model('https://assets.example/a.glb'),
      window.desktop.texture('https://assets.example/b.png'),
      window.desktop.model('https://other.example/a.glb'),
      window.desktop.texture('https://third.example/b.png'),
      window.desktop.model('https://studio.invalid/vessel.glb'),
    ]));
    expect(results.map(r => r.status)).toEqual(['fulfilled', 'fulfilled', 'rejected', 'rejected', 'fulfilled']);
  } finally { await app.close(); }
});

test('cancelled quit, cancelled export and failed writes keep the draft until saved', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'draft-'));
  const file = path.join(dir, 'saved.nsxyz');
  const app = await electron.launch({ args: [path.resolve('tests/electron/electron-main.cjs')] });
  try {
    const page = await app.firstWindow();
    const editor = page.locator('.nsxyzdsl-editor textarea');
    const draft = '"Test/+0+1/+0+1/+0+1":"color: cyan"';
    await editor.fill(draft);
    await app.evaluate(({ dialog, ipcMain }, file) => {
      let prompt = 0;
      (globalThis as any).answers = [];
      ipcMain.on('viewer:finish-close', (_, ok) => (globalThis as any).answers.push(ok));
      dialog.showMessageBox = async () => ({ response: ++prompt === 1 ? 2 : 0, checkboxChecked: false });
      dialog.showSaveDialog = async () => ({
        canceled: prompt === 2, filePath: prompt === 3 ? file + '/missing' : file
      });
    }, file);
    for (let i = 1; i <= 3; i++) {
      await app.evaluate(({ app }) => app.quit());
      await expect.poll(() => app.evaluate(() => (globalThis as any).answers)).toEqual(Array(i).fill(false));
      await expect(editor).toHaveValue(draft);
    }
    await Promise.all([page.waitForEvent('close'), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())]);
    expect(await readFile(file, 'utf8')).toBe(draft);
  } finally {
    if (app.process().exitCode === null) await app.close();
    await rm(dir, { recursive: true, force: true });
  }
});
