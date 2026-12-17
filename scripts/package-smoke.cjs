const { _electron: electron, expect } = require('@playwright/test');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');
(async () => {
  const executable = {
    darwin: 'nsxyz-explorer.app/Contents/MacOS/nsxyz-explorer',
    win32: 'nsxyz-explorer.exe',
    linux: 'nsxyz-explorer',
  }[process.platform];
  if (!executable) throw Error('Unsupported package platform');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nsxyz-explorer-package-'));
  const executablePath = path.resolve(`desktop-output/nsxyz-explorer-${process.platform}-${process.arch}`, executable);
  let app;
  try {
    app = await electron.launch({ executablePath, args: ['--user-data-dir=' + directory] });
    const page = await app.firstWindow();
    await expect(page).toHaveTitle('nsxyz/explorer');
    await expect(page.locator('.brand-mark')).toHaveText('nsxyz/explorer');
    await expect(page.locator('canvas')).toBeVisible();
    const profile = await app.evaluate(({ app }) => ({ packaged: app.isPackaged, directory: app.getPath('userData') }));
    if (!profile.packaged || (await fs.realpath(profile.directory)) !== (await fs.realpath(directory))) throw Error('Packaged smoke profile isolation failed: '+JSON.stringify(profile));
    await expect(page.getByRole('button', { name: 'Workspace', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('region', { name: 'Examples' })).toBeVisible();
    await expect(page.locator('.draft-examples button')).toHaveCount(6);
    await page.getByRole('button', { name: /^Sculpture studio/ }).click();
    await expect(page.getByRole('button', { name: /Start tour.*3 view points/ })).toBeVisible();
    await expect(page.locator('footer')).toHaveCount(0);
    await page.getByRole('button', { name: /^Mass/ }).click();
    await expect(page.locator('.nsxyzdsl-editor textarea')).toHaveValue(/action: force/);
    await page.getByRole('button', { name: 'Remote scene' }).click();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    const files = await fs.readdir(path.resolve('desktop-stage/dist-desktop'), { recursive: true });
    expect(files.map(file => file.split(path.sep).join('/')).filter(file => /\.glb$/i.test(file)).sort()).toEqual(['studio/pendant.glb', 'studio/vessel.glb']);
    const commands = await page.evaluate(() => Object.keys(window.desktop).sort());
    expect(commands).toEqual(['cancelHistory', 'confirmClose', 'model', 'nodeConfigure',
      'nodeHistory', 'nodeStatus', 'onCloseRequest', 'openContent', 'save', 'texture']);
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
    const status = await page.evaluate(() => window.desktop.nodeStatus());
    const { supportedChains } = require('../desktop/chains/index.cjs');
    if (status.state !== 'idle' || status.supportedChains.join() !== supportedChains.join()) throw Error('Unexpected packaged chain registry');
    for (const chain of status.chains) {
      if (status.chains.length > 1) await page.getByLabel('Blockchain', { exact: true }).selectOption(chain.chain);
      await expect(page.getByRole('button', { name: chain.connectLabel || 'Connect to provider', exact: true })).toBeVisible();
    }
    console.log('Packaged renderer and adapters passed', supportedChains);
  } finally { await app?.close(); await fs.rm(directory, {recursive:true,force:true}); }
})().catch(error => { console.error(error); process.exitCode=1; });
