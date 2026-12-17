const { app, BrowserWindow, dialog, ipcMain, protocol, net, session, Menu, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { containedFile } = require('./paths.cjs');
const { modelSource, fetchModel, textureSource, fetchTexture } = require('./remote.cjs');
const { ChainService } = require('./chain-service.cjs');
function contentUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) throw Error('Invalid content URL');
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error('Content URLs must use HTTP(S) without credentials');
  return url.href;
}
let nodeService;
let quitting = false;
let quitRequested = false;
let ready = false;
let closing = false;
let approved = false;
if (!app.requestSingleInstanceLock()) app.quit();
const remoteSources = new Map();
const remoteTokens = new Map();
protocol.registerSchemesAsPrivileged([{ scheme: 'nsxyz-explorer', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);
const root = path.join(__dirname, '../dist-desktop');
let win;
let requestAssets;
function trusted(event) { if (event.sender !== win?.webContents || event.senderFrame !== win.webContents.mainFrame || !event.senderFrame.url.startsWith('nsxyz-explorer://viewer/'))
    throw Error('Untrusted caller'); }
app.whenReady().then(async () => {
 if (!app.hasSingleInstanceLock()) return;
 nodeService = new ChainService(path.join(app.getPath('userData'), 'nsxyz-explorer-chains'));
 nodeService.configuration = nodeService.initialize().catch(error => { nodeService.state = 'error'; nodeService.error = error.message; });

 ipcMain.handle('viewer:node-status', event => { trusted(event); return nodeService.status(); });
 ipcMain.handle('viewer:node-configure', (event, config, chain) => { trusted(event); return nodeService.configure(config, chain); });
 ipcMain.handle('viewer:node-history', (event, key, expected, fromAddressBar) => { trusted(event); return nodeService.history(key, expected, fromAddressBar); });
 ipcMain.handle('viewer:cancel-history', event => { trusted(event); nodeService.lookup?.abort(); });
 ipcMain.handle('viewer:open-content', (event, value) => { trusted(event); return shell.openExternal(contentUrl(value)); });
    protocol.handle('nsxyz-explorer', async (request) => {
        try {
            const url = new URL(request.url);
            if (url.hostname === 'viewer' && url.pathname.startsWith('/remote/')) {
                const token = url.pathname.slice(8).split('/')[0];
                const source = remoteSources.get(token);
                if (source && url.pathname === `/remote/${token}/texture`) return await fetchTexture(net.fetch, source, request.signal);
                if (!source || url.pathname !== `/remote/${token}/asset.glb`) return new Response('Not found', {status:404});
                return await fetchModel(net.fetch, source, request.signal);
            }
            if (url.hostname !== 'viewer') return new Response('Not found', { status: 404 });
            const relative = decodeURIComponent(url.pathname).slice(1) || 'desktop.html';
            const file = await containedFile(root, relative);
            return net.fetch(pathToFileURL(file).href);
        }
        catch {
            return new Response('Not found', { status: 404 });
        }
    });
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    async function saveDraft(source) {
        if (typeof source !== 'string' || Buffer.byteLength(source) > 8 * 1024 * 1024)
            throw Error('Invalid source');
        const result = await dialog.showSaveDialog(win, { defaultPath: 'scene.nsxyz', filters: [{ name: 'nsxyz', extensions: ['nsxyz'] }] });
        if (result.canceled)
            return false;
        await fs.writeFile(result.filePath, source, 'utf8');
        return true;
    }
    ipcMain.handle('viewer:save', (event, source) => {
        trusted(event);
        return saveDraft(source);
    });
    ipcMain.handle('viewer:confirm-close', async (event, source) => {
        trusted(event);
        const { response } = await dialog.showMessageBox(win, {
            type: 'warning', message: 'Save your changes before closing?',
            detail: 'Unsaved edits to the current draft will be lost.',
            buttons: ['Save as…', 'Discard changes', 'Cancel'], defaultId: 0, cancelId: 2,
        });
        return response === 1 || (response === 0 && await saveDraft(source));
    });
    ipcMain.on('viewer:ready', event => { trusted(event); ready = true; });
    ipcMain.on('viewer:finish-close', (event, ok) => {
        trusted(event);
        if (!closing) return;
        closing = false;
        if (ok !== true) { quitRequested = false; return; }
        approved = true;
        if (quitRequested) app.quit();
        else win.close();
    });
    ipcMain.handle('viewer:texture', async (event, value) => {
        trusted(event); const source = textureSource(value);
        await requestAssets(source);
        trusted(event);
        let token = remoteTokens.get(source);
        if (!token) { token = randomUUID(); remoteTokens.set(source, token); remoteSources.set(token, source); }
        return `nsxyz-explorer://viewer/remote/${token}/texture`;
    });
    ipcMain.handle('viewer:model', async (event, value) => {
        trusted(event); const source = modelSource(value);
        // Only these exact, reserved example URLs map to packaged assets.
        if (source === 'https://studio.invalid/vessel.glb') return 'nsxyz-explorer://viewer/studio/vessel.glb';
        if (source === 'https://studio.invalid/pendant.glb') return 'nsxyz-explorer://viewer/studio/pendant.glb';
        await requestAssets(source);
        trusted(event);
        let token = remoteTokens.get(source);
        if (!token) { token = randomUUID(); remoteTokens.set(source, token); remoteSources.set(token, source); }
        return `nsxyz-explorer://viewer/remote/${token}/asset.glb`;
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Viewer', submenu: [{ role: 'about' }, { role: 'quit' }] }, { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, { label: 'View', submenu: [{ role: 'toggleDevTools' }, { role: 'togglefullscreen' }] }]));
    function create() {
        win = new BrowserWindow({ width: 1440, height: 900, title: 'nsxyz/explorer — Experimental', backgroundColor: '#151820', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
        const owner = win;
        ready = closing = approved = quitRequested = false;
        owner.on('close', event => {
            if (!ready || approved || owner.webContents.isCrashed()) return;
            event.preventDefault();
            if (closing) return;
            closing = true;
            owner.webContents.send('viewer:check-close');
        });
        const decisions = new Map();
        let prompts = Promise.resolve();
        let blockRemaining = false;
        requestAssets = async source => {
            const { origin } = new URL(source);
            // Coalesce parallel model variants and texture maps. Ask one host at a time.
            if (!decisions.has(origin)) {
                const choice = prompts.then(async () => {
                    if (blockRemaining || owner.isDestroyed()) return false;
                    const result = await dialog.showMessageBox(owner, {
                        type: 'question', message: 'Load external models and textures?',
                        detail: origin + '\n\nThis host can see your IP address and requested file URLs. Allow only hosts you trust. Your choice lasts until you close this window.',
                        buttons: ['Block', 'Allow this host', 'Block all new hosts'], defaultId: 0, cancelId: 0,
                    });
                    if (result.response === 2) blockRemaining = true;
                    return result.response === 1;
                });
                decisions.set(origin, choice);
                prompts = choice.then(() => {}, () => {});
            }
            if (!await decisions.get(origin)) throw Error('External assets blocked for ' + origin);
        };
        owner.on('closed', () => { remoteTokens.clear(); remoteSources.clear(); });
        win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        win.webContents.on('will-navigate', (event) => event.preventDefault());
        win.webContents.on('will-frame-navigate', (event) => { if (!event.isMainFrame) { try { contentUrl(event.url); } catch { event.preventDefault(); } } });
        win.webContents.on('will-attach-webview', (event) => event.preventDefault());
        win.webContents.on('render-process-gone', (_event, details) => console.error('Renderer stopped:', details.reason));
        win.loadURL('nsxyz-explorer://viewer/desktop.html');
    }
    create();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0)
        create(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin')
    app.quit(); });

// A cancelled close must leave history and the current session running.
app.on('before-quit', event => {
 if (quitting || !nodeService) return;
 event.preventDefault();
 if (win && !win.isDestroyed() && ready && !approved && !win.webContents.isCrashed()) {
     quitRequested = true;
     win.close();
     return;
 }
 quitting = true;
 if (nodeService.state === 'starting') nodeService.child?.kill('SIGTERM');
 nodeService.configuration.catch(() => {}).then(() => nodeService.stop()).finally(() => app.quit());
});
