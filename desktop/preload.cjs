const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', Object.freeze({
    nodeStatus: () => ipcRenderer.invoke('viewer:node-status'),
    nodeConfigure: (config, chain) => ipcRenderer.invoke('viewer:node-configure', config, chain),
    nodeHistory: (key, expected, fromAddressBar) => ipcRenderer.invoke('viewer:node-history', key, expected, fromAddressBar),
    cancelHistory: () => ipcRenderer.invoke('viewer:cancel-history'),
    openContent: url => ipcRenderer.invoke('viewer:open-content', url),
    confirmClose: source => ipcRenderer.invoke('viewer:confirm-close', source),
    onCloseRequest: callback => {
        const check = async () => {
            let approved = false;
            try { approved = await callback(); }
            finally { ipcRenderer.send('viewer:finish-close', approved); }
        };
        ipcRenderer.on('viewer:check-close', check);
        ipcRenderer.send('viewer:ready');
        return () => ipcRenderer.removeListener('viewer:check-close', check);
    },
    save: (source) => ipcRenderer.invoke('viewer:save', source),
    texture: source => ipcRenderer.invoke('viewer:texture', source),
    model: (source) => ipcRenderer.invoke('viewer:model', source),
}));
