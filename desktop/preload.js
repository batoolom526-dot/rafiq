/* preload.js: the only bridge between the pages and the main process. Named channels only.
   The account token never reaches the pages: chat, voice and sync calls run in the main process. */
const { contextBridge, ipcRenderer } = require('electron');

const LISTEN = ['geometry', 'cursor', 'power', 'tray', 'settings', 'feed', 'say', 'focus', 'weather', 'moment', 'account', 'account-changed', 'panel-tab', 'visitor', 'visit-back', 'away', 'scene-preview', 'buddy', 'app', 'say-live', 'fresh', 'idle'];
const SEND = ['mouse', 'poll-rate', 'hitbox', 'drag', 'settings:set', 'quit', 'panel:open', 'feed', 'say', 'focus:set', 'open:web', 'scene:preview', 'buddy:call'];
const INVOKE = ['settings:get', 'power:get', 'idle:get', 'focus:get', 'account:get', 'account:login', 'account:logout', 'agent:ask', 'tts', 'friends:list', 'friends:add', 'friends:accept', 'friends:decline', 'friends:remove', 'friends:report', 'visit:go', 'visit:respond', 'rewards:redeem', 'screen:look', 'city:search', 'city:set', 'habits:get', 'habits:erase'];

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
