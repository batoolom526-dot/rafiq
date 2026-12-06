/* main.js: the main process. A transparent click-through overlay (Rafiq herself), a small panel
   window (talk, snacks, outfit, voice, dialects, account), a tray menu, settings, the link to the
   Rafiq account (token encrypted with the OS keychain), weather, break tracking and voice cache. */
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor, safeStorage, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'win32') app.setAppUserModelId('com.rafiq.app');
if (!app.requestSingleInstanceLock()) app.quit();

const SITE = 'https://rafiq-three-mu.vercel.app';
const API = SITE + '/api/';

/* ---------- settings ---------- */
const OUTFIT_KEYS = ['auto', 'usual', 'hoodie', 'blazer', 'gym', 'pajamas', 'friday', 'jersey', 'winter', 'rain', 'beach'];
const OUTFIT_NAMES = { auto: 'Automatic (time + weather)', usual: 'Cardigan', hoodie: 'Hoodie', blazer: 'Blazer', gym: 'Gym', pajamas: 'Pajamas', friday: 'Friday (abaya / thobe)', jersey: 'Match jersey', winter: 'Winter coat', rain: 'Raincoat', beach: 'Beach' };
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = {
  name: 'Rafiq',
  look: { gender: 'female', skin: 'light', hijab: true, hijabColor: '#f3f0e8', hair: 'black', hairStyle: 'long', eyes: 'brown', glasses: false, beard: false },
  outfit: 'auto',
  chatty: 'normal', // quiet | normal | chatty
  voiceMode: 'voice', // voice (ElevenLabs when signed in, else Windows) | system (Windows voice) | soft (soft pops) | off
  voice: 'NQyF5U0t336unYhQXcuv', // Mimi, soft Lebanese
  dialects: ['en', 'ps', 'eg', 'shami'],
  localLines: true,
  visible: true,
  breakEvery: 50, // minutes of activity before a stretch reminder (0 = off)
  scenes: true, // weather scenes above the taskbar
  pet: 'lulu', // a buddy animal that lives with her (null = none)
  buddyNames: {}, // your own names for buddies
  buddiesDropIn: true, // cousins, friends and animals drop by now and then
  allowVisits: true, // friends' Rafiqs can visit (never during focus or sleep)
  city: { name: 'Bethlehem', lat: 31.7054, lon: 35.2024 },
  weekend: [4, 5], // Thursday, Friday
};
let settings = { ...DEFAULTS };
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch { settings = { ...DEFAULTS }; }
  delete settings.sounds; // replaced by voiceMode
}
function saveSettings() {
  try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (e) { console.error('settings save failed', e); }
}
function setSettings(patch) {
  if (!patch || typeof patch !== 'object') return;
  const allowed = Object.keys(DEFAULTS);
  for (const k of Object.keys(patch)) if (allowed.includes(k)) settings[k] = patch[k];
  if (!OUTFIT_KEYS.includes(settings.outfit)) settings.outfit = 'auto';
  saveSettings();
  broadcast('settings', settings);
  if (tray) { tray.setToolTip(settings.name); tray.setContextMenu(trayMenu()); }
}

/* ---------- windows ---------- */
let win = null, panel = null, tray = null, geometry = null;
const broadcast = (ch, data) => [win, panel].forEach((w) => w && !w.isDestroyed() && w.webContents.send(ch, data));
const toOverlay = (ch, data) => win && !win.isDestroyed() && win.webContents.send(ch, data);

function computeGeometry() {
  const d = screen.getPrimaryDisplay();
  geometry = { bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor };
  return geometry;
}
function fitWindow() {
  const g = computeGeometry();
  if (!win) return;
  win.setBounds(g.bounds);
  toOverlay('geometry', {
    width: g.bounds.width, height: g.bounds.height,
    floor: g.workArea.y + g.workArea.height - g.bounds.y,
    left: g.workArea.x - g.bounds.x, right: g.workArea.x + g.workArea.width - g.bounds.x,
    scaleFactor: g.scaleFactor,
  });
}
const secure = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true };

function createWindow() {
  const g = computeGeometry();
  win = new BrowserWindow({
    x: g.bounds.x, y: g.bounds.y, width: g.bounds.width, height: g.bounds.height,
    transparent: true, backgroundColor: '#00000000', frame: false, hasShadow: false,
    focusable: false, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, alwaysOnTop: true, show: false,
    webPreferences: { ...secure, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { win.showInactive(); fitWindow(); });
  win.webContents.on('did-finish-load', () => { fitWindow(); pushState(); });
}

function openPanel(tab) {
  if (panel && !panel.isDestroyed()) {
    if (tab) panel.webContents.send('panel-tab', tab);
    panel.show(); panel.focus(); return;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const w = 380, h = 580;
  panel = new BrowserWindow({
    width: w, height: h, x: wa.x + wa.width - w - 16, y: wa.y + wa.height - h - 16,
    title: `${settings.name}`, icon: path.join(__dirname, 'icons', 'tray-32.png'),
    resizable: true, minWidth: 320, minHeight: 420, autoHideMenuBar: true, show: false, backgroundColor: '#f6f1e7',
    webPreferences: secure,
  });
  panel.setMenu(null);
  panel.loadFile(path.join(__dirname, 'panel.html'), { query: { tab: tab || 'talk' } });
  panel.once('ready-to-show', () => panel.show());
  panel.on('closed', () => { panel = null; });
  // links (download page, web app) open in the browser, never inside the panel
  panel.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  panel.webContents.on('will-navigate', (e) => e.preventDefault());
}

/* ---------- cursor polling (the page can't see the mouse while click-through) ---------- */
const RATES = { fast: 16, normal: 125, idle: 1000 };
let pollRate = 'normal';
let lastCursor = { x: -1, y: -1 };
function pollCursor() {
  if (win && !win.isDestroyed() && geometry) {
    const p = screen.getCursorScreenPoint();
    const x = p.x - geometry.bounds.x, y = p.y - geometry.bounds.y;
    if (x !== lastCursor.x || y !== lastCursor.y) { lastCursor = { x, y }; toOverlay('cursor', lastCursor); }
  }
  setTimeout(pollCursor, RATES[pollRate] || 125);
}

/* ---------- tray ---------- */
let focusUntil = 0;
function trayMenu() {
  const focusing = focusUntil > Date.now();
  return Menu.buildFromTemplate([
    { label: `Talk to ${settings.name}`, click: () => openPanel('talk') },
    { label: 'Feed a snack', click: () => openPanel('snacks') },
    { label: 'Visit a friend', click: () => openPanel('friends') },
    { label: 'Buddies', click: () => openPanel('buddies') },
    {
      label: 'Outfit', submenu: OUTFIT_KEYS.map((k) => ({
        label: OUTFIT_NAMES[k], type: 'radio', checked: settings.outfit === k, click: () => setSettings({ outfit: k }),
      })),
    },
    focusing
      ? { label: 'Stop focus mode', click: () => setFocus(0) }
      : { label: 'Focus mode', submenu: [15, 25, 45, 60].map((m) => ({ label: `${m} minutes`, click: () => setFocus(m) })) },
    { label: 'Settings', click: () => openPanel('look') },
    { type: 'separator' },
    { label: settings.visible ? `Hide ${settings.name}` : `Show ${settings.name}`, click: () => setSettings({ visible: !settings.visible }) },
    { label: 'Open Rafiq web app', click: () => shell.openExternal(SITE + '/app/') },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
}
function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icons', process.platform === 'win32' ? 'tray-32.png' : 'tray-16.png')));
  tray.setToolTip(settings.name);
  tray.setContextMenu(trayMenu());
  tray.on('click', () => openPanel('talk'));
}
function setFocus(minutes) {
  focusUntil = minutes ? Date.now() + minutes * 60000 : 0;
  broadcast('focus', { until: focusUntil, minutes });
  if (tray) tray.setContextMenu(trayMenu());
}

/* ---------- Rafiq account: same login as the web app ---------- */
const ACCOUNT_FILE = () => path.join(app.getPath('userData'), 'account.bin');
let account = null; // { token, user: {id, email, name} }
function loadAccount() {
  try {
    const raw = fs.readFileSync(ACCOUNT_FILE());
    const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
    account = JSON.parse(text);
  } catch { account = null; }
}
function saveAccount() {
  try {
    if (!account) { fs.rmSync(ACCOUNT_FILE(), { force: true }); return; }
    const text = JSON.stringify(account);
    fs.writeFileSync(ACCOUNT_FILE(), safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, 'utf8'));
  } catch (e) { console.error('account save failed', e); }
}
async function api(p, opts = {}) {
  const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
  if (account && account.token) headers.Authorization = 'Bearer ' + account.token;
  const res = await fetch(API + p, { ...opts, headers, signal: AbortSignal.timeout(opts.timeout || 30000) });
  if (res.status === 401 && account) { account = null; saveAccount(); broadcast('account', publicAccount()); }
  if (!res.ok) {
    let msg = 'Something went wrong. Please try again.';
    try { msg = (await res.json()).error || msg; } catch {}
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return opts.raw ? res : res.json();
}
const publicAccount = () => (account ? { email: account.user.email, name: account.user.name } : null);

/* app data from the account (profile, tasks, rewards, focus): read and write like the web app */
let docs = {}; // key -> { value, updatedAt }
async function pullDocs() {
  if (!account) return;
  const { docs: list } = await api('sync');
  docs = {};
  for (const d of list) { try { docs[d.key] = { value: JSON.parse(d.json), updatedAt: d.updatedAt }; } catch {} }
}
async function putDoc(key, value) {
  const updatedAt = Date.now();
  docs[key] = { value, updatedAt };
  await api('sync/' + key, { method: 'PUT', body: JSON.stringify({ json: JSON.stringify(value), updatedAt }) });
}
const openTasks = () => ((docs.tasks && docs.tasks.value) || []).filter((t) => t && t.status === 'todo');
function summary() {
  if (!account) return null;
  const profile = (docs.profile && docs.profile.value) || {};
  const rewards = (docs.rewards && docs.rewards.value) || {};
  const focus = (docs.focus && docs.focus.value) || {};
  const today = new Date().toISOString().slice(0, 10);
  const tasks = openTasks().sort((a, b) => (a.scheduledFor === today ? -1 : 0) - (b.scheduledFor === today ? -1 : 0) || (a.due || '9') .localeCompare(b.due || '9'));
  return {
    name: profile.name || account.user.name || '',
    sparks: Number(rewards.sparks) || 0,
    nextTask: tasks[0] ? tasks[0].title : null,
    openCount: tasks.length,
    appFocus: focus.phase === 'running' && focus.endsAt > Date.now() ? { until: focus.endsAt, title: focus.title } : null,
  };
}
async function refreshAccount() {
  if (!account) { toOverlay('account', null); return; }
  try { await pullDocs(); } catch {}
  const s = summary();
  toOverlay('account', s);
  if (s && s.appFocus && focusUntil < s.appFocus.until) { focusUntil = s.appFocus.until; broadcast('focus', { until: focusUntil, minutes: Math.round((focusUntil - Date.now()) / 60000), fromApp: true }); }
}

function agentContext() {
  const s = summary() || {};
  const now = new Date();
  return [
    `today=${now.toISOString().slice(0, 10)} ${now.toLocaleDateString('en', { weekday: 'long' })} ${now.toTimeString().slice(0, 5)}`,
    `client=desktop pixel companion named ${settings.name}. Keep replies short and playful (1-3 sentences) unless asked a real question.`,
    `user dialects she speaks: ${settings.dialects.join(',')} (en=English slang, ps=Palestinian, eg=Egyptian, gulf, shami=Syrian/Lebanese, jo=Jordanian, iq=Iraqi, ma=Moroccan, fusha=formal). Reply in the user's language; mix in their dialects naturally.`,
    `city=${settings.city.name} weather=${weather ? `${weather.temp}C ${weather.kind}` : 'unknown'}`,
    `name=${s.name || '-'} sparks=${s.sparks || 0} focus=${focusUntil > Date.now() ? 'running' : 'idle'}`,
    'tasks (id|title|space|due):',
    ...openTasks().slice(0, 15).map((t) => `${t.id}|${t.title}|${t.space}${t.due ? '|due ' + t.due : ''}${t.scheduledFor ? '|on ' + t.scheduledFor : ''}`),
  ].join('\n');
}
const uid = () => crypto.randomBytes(6).toString('base64url');
async function runActions(actions) {
  const notes = [];
  const tasks = ((docs.tasks && docs.tasks.value) || []).slice();
  let changed = false;
  for (const a of (actions || []).slice(0, 8)) {
    const i = (a && a.input) || {};
    if (a.name === 'add_task' && i.title) {
      const steps = (Array.isArray(i.steps) ? i.steps : []).slice(0, 8).map((s, k) => ({ id: uid(), title: String(s).slice(0, 140), minutes: k === 0 ? 3 : 10, done: false }));
      tasks.push({
        id: uid(), space: ['study', 'work', 'health', 'home', 'money', 'growth'].includes(i.space) ? i.space : 'study', kind: 'task', notes: '',
        importance: 2, difficulty: 2, estimateMin: Math.max(5, Math.min(480, Number(i.estimate_min) || 30)), actualMin: 0, steps,
        status: 'todo', postponed: 0, postponeReasons: [], createdAt: Date.now(), title: String(i.title).slice(0, 140),
        ...(/^\d{4}-\d{2}-\d{2}$/.test(i.due || '') ? { due: i.due } : {}),
      });
      changed = true; notes.push('+ ' + i.title);
    } else if (a.name === 'complete_task') {
      const t = tasks.find((x) => x.id === i.task_id && x.status === 'todo');
      if (t) { t.status = 'done'; t.doneAt = Date.now(); changed = true; notes.push('✓ ' + t.title); }
    } else if (a.name === 'schedule_task' && /^\d{4}-\d{2}-\d{2}$/.test(i.date || '')) {
      const t = tasks.find((x) => x.id === i.task_id);
      if (t) { t.scheduledFor = i.date; changed = true; notes.push('→ ' + t.title + ' on ' + i.date); }
    } else if (a.name === 'start_focus') {
      setFocus(Math.max(5, Math.min(90, Number(i.minutes) || 25)));
      notes.push('Focus ' + (Number(i.minutes) || 25) + ' min');
    } else if (a.name === 'just_start' && i.what) {
      notes.push('Just start: ' + i.what);
    }
  }
  if (changed) await putDoc('tasks', tasks);
  return notes;
}

/* ---------- voice: ElevenLabs through the Rafiq server, cached on disk for repeated lines ---------- */
const CACHE_DIR = () => path.join(app.getPath('userData'), 'voice-cache');
async function tts({ text, cache }) {
  if (!account) throw Object.assign(new Error('Sign in for the natural voice'), { status: 401 });
  const clean = String(text || '').slice(0, 600);
  const file = path.join(CACHE_DIR(), crypto.createHash('sha1').update(settings.voice + '|' + clean).digest('hex') + '.mp3');
  if (cache && fs.existsSync(file)) return fs.readFileSync(file);
  const res = await api('tts', { method: 'POST', body: JSON.stringify({ text: clean, voice: settings.voice }), raw: true });
  const buf = Buffer.from(await res.arrayBuffer());
  if (cache) { try { fs.mkdirSync(CACHE_DIR(), { recursive: true }); fs.writeFileSync(file, buf); } catch {} }
  return buf;
}

/* ---------- weather (Open-Meteo, free, no key) ---------- */
let weather = null;
async function fetchWeather() {
  try {
    const { lat, lon } = settings.city;
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const code = j.current.weather_code, temp = Math.round(j.current.temperature_2m);
    const kind = [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code) ? 'rain' : [71, 73, 75, 77, 85, 86].includes(code) ? 'snow' : temp <= 10 ? 'cold' : temp >= 30 ? 'hot' : 'clear';
    const sky = [45, 48].includes(code) ? 'fog' : [2, 3].includes(code) ? 'cloudy' : 'clear';
    weather = { temp, kind, code, sky, wind: Math.round(j.current.wind_speed_10m || 0), isDay: !!j.current.is_day, city: settings.city.name };
    toOverlay('weather', weather);
  } catch { /* offline: try again later */ }
  setTimeout(fetchWeather, 30 * 60000);
}

/* ---------- breaks: count active minutes from system idle time ---------- */
let activeMin = 0;
function trackActivity() {
  const idle = powerMonitor.getSystemIdleTime();
  if (idle >= 300) activeMin = 0; // away for 5+ minutes: that was a break
  else if (idle < 60) activeMin++;
  if (settings.breakEvery && activeMin >= settings.breakEvery && focusUntil < Date.now()) {
    toOverlay('moment', { key: 'breakTime', vars: { min: activeMin } });
    activeMin = 0;
  }
}

function pushState() {
  toOverlay('account', summary());
  if (weather) toOverlay('weather', weather);
  if (focusUntil > Date.now()) toOverlay('focus', { until: focusUntil, minutes: Math.round((focusUntil - Date.now()) / 60000) });
}

/* ---------- friends and visits ---------- */
let awayUntil = 0;
const sleeping = () => { const h = new Date().getHours(); return h >= 23 || h < 7; };
async function heartbeat() {
  if (!account) return;
  if (powerMonitor.getSystemIdleTime() > 600) return; // away from the computer: look offline
  try {
    const r = await api('presence', {
      method: 'POST',
      body: JSON.stringify({
        busy: focusUntil > Date.now() ? 'focus' : sleeping() ? 'sleep' : null,
        away: awayUntil > Date.now(), allowVisits: settings.allowVisits !== false,
        companion: settings.name, look: settings.look, outfit: settings.outfit === 'auto' ? 'usual' : settings.outfit,
      }),
    });
    for (const v of r.visitors || []) { toOverlay('visitor', v); setTimeout(refreshAccount, 3000); }
    for (const b of r.returned || []) toOverlay('visit-back', b);
  } catch { /* offline: try next minute */ }
}
ipcMain.handle('friends:list', async () => { const r = await api('friends'); return { ...r, sparks: (summary() || {}).sparks || 0, allowVisits: settings.allowVisits !== false }; });
ipcMain.handle('friends:add', (_e, code) => api('friends/add', { method: 'POST', body: JSON.stringify({ code: String(code || '') }) }));
ipcMain.handle('friends:accept', (_e, id) => api('friends/accept', { method: 'POST', body: JSON.stringify({ id: String(id) }) }));
ipcMain.handle('friends:decline', (_e, id) => api('friends/decline', { method: 'POST', body: JSON.stringify({ id: String(id) }) }));
ipcMain.handle('friends:remove', (_e, id) => api('friends/' + encodeURIComponent(String(id)), { method: 'DELETE' }));
ipcMain.handle('visit:go', async (_e, { to, message }) => {
  if (focusUntil > Date.now()) throw new Error('Finish your focus session first, then go visiting!');
  if (awayUntil > Date.now()) throw new Error(`${settings.name} is already out visiting.`);
  const r = await api('visits', { method: 'POST', body: JSON.stringify({ to: String(to), message: String(message || '').slice(0, 80) }) });
  awayUntil = Date.now() + r.stayMs;
  toOverlay('away', { to: r.to, until: awayUntil });
  await refreshAccount();
  return r;
});

/* ---------- IPC (only these channels exist; see preload.js) ---------- */
ipcMain.on('mouse', (_e, interactive) => { if (win) win.setIgnoreMouseEvents(!interactive, { forward: true }); });
ipcMain.on('poll-rate', (_e, rate) => { if (RATES[rate]) pollRate = rate; });
ipcMain.handle('settings:get', () => settings);
ipcMain.on('settings:set', (_e, patch) => setSettings(patch));
ipcMain.handle('power:get', () => ({ onBattery: powerMonitor.isOnBatteryPower ? powerMonitor.isOnBatteryPower() : false }));
ipcMain.handle('idle:get', () => powerMonitor.getSystemIdleTime());
ipcMain.on('panel:open', (_e, tab) => openPanel(typeof tab === 'string' ? tab : 'talk'));
ipcMain.on('feed', (_e, key) => toOverlay('feed', String(key)));
ipcMain.on('buddy:call', (_e, id) => toOverlay('buddy', String(id)));
ipcMain.on('scene:preview', (_e, k) => toOverlay('scene-preview', typeof k === 'string' ? k : null));
ipcMain.on('say', (_e, text) => toOverlay('say', String(text).slice(0, 400)));
ipcMain.on('focus:set', (_e, minutes) => setFocus(Math.max(0, Math.min(120, Number(minutes) || 0))));
ipcMain.handle('focus:get', () => ({ until: focusUntil }));
ipcMain.handle('account:get', () => ({ account: publicAccount(), summary: summary() }));
ipcMain.handle('account:login', async (_e, { email, password, name, signup }) => {
  const r = await api(signup ? 'auth/signup' : 'auth/login', { method: 'POST', body: JSON.stringify(signup ? { name, email, password } : { email, password }) });
  account = { token: r.token, user: r.user };
  saveAccount();
  await refreshAccount();
  broadcast('account-changed', publicAccount());
  toOverlay('moment', { key: 'linked' });
  heartbeat();
  return { account: publicAccount(), summary: summary() };
});
ipcMain.handle('account:logout', () => { account = null; docs = {}; saveAccount(); toOverlay('account', null); broadcast('account-changed', null); return true; });
ipcMain.handle('agent:ask', async (_e, { message, history }) => {
  if (!account) throw new Error('Sign in to your Rafiq account to chat with me (Account tab).');
  try { await pullDocs(); } catch {}
  const r = await api('agent', { method: 'POST', timeout: 60000, body: JSON.stringify({ message: String(message).slice(0, 4000), history: (history || []).slice(-6), context: agentContext() }) });
  const notes = await runActions(r.actions);
  toOverlay('account', summary());
  return { text: r.text || '', notes };
});
ipcMain.handle('tts', async (_e, args) => tts(args || {}));
ipcMain.on('open:web', () => shell.openExternal(SITE + '/app/'));
ipcMain.on('quit', () => app.quit());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadSettings();
  loadAccount();
  createWindow();
  createTray();
  pollCursor();
  fetchWeather();
  refreshAccount();
  setInterval(refreshAccount, 5 * 60000);
  setInterval(trackActivity, 60000);
  setInterval(heartbeat, 60000);
  setTimeout(heartbeat, 5000);
  screen.on('display-metrics-changed', fitWindow);
  screen.on('display-added', fitWindow);
  screen.on('display-removed', fitWindow);
  powerMonitor.on('on-battery', () => toOverlay('power', { onBattery: true }));
  powerMonitor.on('on-ac', () => toOverlay('power', { onBattery: false }));
});
app.on('second-instance', () => openPanel('talk'));
app.on('window-all-closed', (e) => e.preventDefault()); // closing the panel keeps Rafiq running
