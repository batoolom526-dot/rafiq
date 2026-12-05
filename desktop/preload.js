/* preload.js: the only bridge between the page and the main process. Named channels only. */
const { contextBridge, ipcRenderer } = require('electron');

const LISTEN = ['geometry', 'cursor', 'power', 'tray', 'settings'];
const SEND = ['mouse', 'poll-rate', 'settings:set', 'quit'];
const INVOKE = ['settings:get', 'power:get', 'idle:get'];

contextBridge.exposeInMainWorld('rafiqBridge', {
  on: (channel, cb) => {
    if (!LISTEN.includes(channel)) return () => {};
    const h = (_e, data) => cb(data);
    ipcRenderer.on(channel, h);
    return () => ipcRenderer.removeListener(channel, h);
  },
  send: (channel, data) => { if (SEND.includes(channel)) ipcRenderer.send(channel, data); },
  invoke: (channel, data) => (INVOKE.includes(channel) ? ipcRenderer.invoke(channel, data) : Promise.reject(new Error('blocked channel'))),
});
