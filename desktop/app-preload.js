/* app-preload.js: runs in the Rafiq web app window. Only on the Rafiq site, it lets the app
   share your sign-in with the character and show/hide her. Nothing else is exposed. */
const { contextBridge, ipcRenderer } = require('electron');

if (location.origin === 'https://rafiq-three-mu.vercel.app') {
  contextBridge.exposeInMainWorld('rafiqDesktop', {
    setAccount: (a) => ipcRenderer.invoke('desk:account', a ? { token: String(a.token || ''), user: a.user || {} } : null),
    getAccount: () => ipcRenderer.invoke('desk:token'),
    getState: () => ipcRenderer.invoke('desk:state'),
    set: (patch) => ipcRenderer.send('desk:set', patch),
    openPanel: (tab) => ipcRenderer.send('desk:panel', tab),
    synced: () => ipcRenderer.send('desk:synced'),
  });
}
