/* main.js: the main process. A transparent click-through overlay (Rafiq herself), a small panel
   window (talk, snacks, outfit, voice, dialects, account), a tray menu, settings, the link to the
   Rafiq account (token encrypted with the OS keychain), weather, break tracking and voice cache. */
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor, safeStorage, shell, desktopCapturer, globalShortcut } = require('electron');
const screenwatch = require('./screenwatch');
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
  pet: null, // a buddy animal that lives with her (null = none); must be one of myBuddies
  myBuddies: [], // pretend buddies you added (ids from buddies.js); everyone starts with none
  buddyNames: {}, // your own names for buddies
  buddiesDropIn: false, // pretend buddies (cousins, friends, animals) drop by on their own; off unless you turn it on
  movement: 'walk', // walk | stay (she stays where you put her)
  stayX: null, // where she stays (px from the left), set by dragging her
  climb: true, // she can sit on top of the window you're using
  spot: 'auto', // auto | desk | bed | sofa | breakfast | none: furniture around her
  screenComments: true, // short comments on the kind of app you're in (only the app type stays on this PC)
  v: 3,
  allowVisits: true, // friends' Rafiqs can visit (never during focus or sleep)
  city: null, // { name, lat, lon, auto }: auto = found from your location (changeable in Look > Weather)
  weekend: [4, 5], // Thursday, Friday
  quietFullscreen: true, // hide while a full-screen video, game or slideshow is in front
  userGender: '', // how she talks to you in Arabic: '' = from your Rafiq account (About you), 'female' | 'male'
  mode: 'auto', // what you're doing: auto | study | work | fun | life (changes what she talks about)
  learnHabits: true, // remember when you usually study (kept on this PC)
  syncHabits: false, // also keep them in your Rafiq account
  hyperGuard: true, // after 90 minutes without a break, a gentle stop-and-drink-water
};
const FEMALE_VOICES = ['NQyF5U0t336unYhQXcuv', '6ZvbKYJmZfL6zVBzLwpV', '80le32Uz2DfWFo4Foz0p', 'I3u6waC588j43py1kDN2'];
const MALE_VOICES = ['yj98XMKoIiQ9r3DGZiml', 'e03v4EOdiJx2f7DwQZhQ', 'tYUrGoiVArPdvYiX83a0', 'YCN2uLvOoKxKJtRmeub3'];
let settings = { ...DEFAULTS };
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch { settings = { ...DEFAULTS }; }
  delete settings.sounds; // replaced by voiceMode
  if (!(settings.v >= 2)) { settings.buddiesDropIn = false; settings.v = 2; saveSettings(); } // pretend drop-ins are opt-in now
  if (!(settings.v >= 3)) { // buddies became "add your own": people who already had them keep all of them, with the names they knew
    const OLD_NAMES = { anoud: 'Anoud', narees: 'Narees', donia: 'Donia', aboud: 'Aboud', sadeen: 'Sadeen', hadeel: 'Hadeel', nadin: 'Nadin', hala: 'Hala', manar: 'Manar', mo: 'Mo' };
    settings.myBuddies = require('./buddies').BUDDIES.map((b) => b.id);
    settings.buddyNames = { ...OLD_NAMES, ...(settings.buddyNames || {}) };
    settings.v = 3; saveSettings();
  }
  if (settings.city && settings.city.name === 'Bethlehem' && settings.city.lat === 31.7054 && !settings.city.chosen) settings.city = null; // the old default: use their own location
  if (!Array.isArray(settings.myBuddies)) settings.myBuddies = [];
  if (settings.pet && !settings.myBuddies.includes(settings.pet)) settings.pet = null;
}
function saveSettings() {
  try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (e) { console.error('settings save failed', e); }
}
function setSettings(patch) {
  if (!patch || typeof patch !== 'object') return;
  const prevGender = (settings.look && settings.look.gender) || 'female';
  const allowed = Object.keys(DEFAULTS);
  for (const k of Object.keys(patch)) if (allowed.includes(k)) settings[k] = patch[k];
  if (!OUTFIT_KEYS.includes(settings.outfit)) settings.outfit = 'auto';
  if (!['walk', 'stay'].includes(settings.movement)) settings.movement = 'walk';
  if (!['auto', 'desk', 'bed', 'sofa', 'breakfast', 'none'].includes(settings.spot)) settings.spot = 'auto';
  if (settings.stayX !== null && !Number.isFinite(settings.stayX)) settings.stayX = null;
  const c = settings.city;
  if (c && !(c.name && Number.isFinite(c.lat) && Number.isFinite(c.lon))) settings.city = null;
  const ids = require('./buddies').BUDDIES.map((b) => b.id);
  settings.myBuddies = Array.isArray(settings.myBuddies) ? [...new Set(settings.myBuddies.filter((id) => ids.includes(id)))] : [];
  if (settings.pet && !settings.myBuddies.includes(settings.pet)) settings.pet = null;
  if (!['', 'female', 'male'].includes(settings.userGender)) settings.userGender = '';
  // her voice follows her look: switching to a boy picks a male voice (and back), unless you chose one of that kind already
  if (patch.look && patch.look.gender && patch.look.gender !== prevGender) {
    const male = patch.look.gender === 'male';
    if (male && FEMALE_VOICES.includes(settings.voice)) settings.voice = MALE_VOICES[0];
    if (!male && MALE_VOICES.includes(settings.voice)) settings.voice = FEMALE_VOICES[0];
  }
  if (!['auto', 'study', 'work', 'fun', 'life'].includes(settings.mode)) settings.mode = 'auto';
  if (patch.learnHabits === false || patch.syncHabits === false) habitsChanged();
  saveSettings();
  if (patch.visible === true) { hideUntil = 0; clearTimeout(hideTimer); }
  if (settings.quietFullscreen === false) fsHidden = false;
  if (panel && !panel.isDestroyed()) panel.webContents.send('settings', settings);
  toOverlay('settings', overlaySettings());
  if (tray) { tray.setToolTip(settings.name); tray.setContextMenu(trayMenu()); }
}

/* ---------- hiding: for a while, by shortcut, or while something is full screen ----------
   settings.visible is the lasting choice; hideUntil ("Hide for 1 hour") and full screen are temporary.
   The overlay only sees the result, so the panel keeps showing your real choices. */
let hideUntil = 0, fsHidden = false, hideTimer = null;
const effVisible = () => settings.visible !== false && hideUntil <= Date.now() && !fsHidden;
// who you are (from About you in the app, or this PC's choice): used for her Arabic grammar and tips
function aboutYou() {
  const p = (docs.profile && docs.profile.value) || {};
  const gender = settings.userGender || (['female', 'male'].includes(p.gender) ? p.gender : 'female');
  return { gender, role: p.role || '', major: String(p.major || '').slice(0, 60), job: String(p.job || '').slice(0, 60) };
}
const overlaySettings = () => ({ ...settings, visible: effVisible(), you: aboutYou() });
function refreshHidden() {
  toOverlay('settings', overlaySettings());
  if (tray) tray.setContextMenu(trayMenu());
}
function hideFor(ms) {
  hideUntil = ms ? Date.now() + ms : 0;
  clearTimeout(hideTimer);
  if (ms) hideTimer = setTimeout(() => { hideUntil = 0; refreshHidden(); }, ms + 500);
  refreshHidden();
}
function toggleHidden() {
  if (settings.visible === false || hideUntil > Date.now()) { hideUntil = 0; clearTimeout(hideTimer); setSettings({ visible: true }); }
  else setSettings({ visible: false });
}
const HIDE_KEY = 'Control+Alt+H';
function registerShortcut() {
  try { globalShortcut.register(HIDE_KEY, toggleHidden); } catch {} // taken by another app: the tray item still works
}

/* ---------- windows ---------- */
let win = null, panel = null, tray = null, geometry = null;
let appWin = null;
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
/* click-through: the overlay sends the boxes she and her bubble occupy; every check here decides
   whether the cursor is over one (also when the mouse is still and she walks under it). While you
   hold the mouse button on her she stays grabbable until you let go. */
let hitboxes = [], pressed = 0, interactive = false;
function setInteractive(on) {
  if (on === interactive || !win || win.isDestroyed()) return;
  interactive = on;
  win.setIgnoreMouseEvents(!on, { forward: true });
}
function pollCursor() {
  let near = false;
  if (win && !win.isDestroyed() && geometry) {
    const p = screen.getCursorScreenPoint();
    const x = p.x - geometry.bounds.x, y = p.y - geometry.bounds.y;
    if (x !== lastCursor.x || y !== lastCursor.y) { lastCursor = { x, y }; toOverlay('cursor', lastCursor); }
    if (pressed && Date.now() - pressed > 120000) pressed = 0; // never stay grabbed forever
    const inBox = (m) => hitboxes.some(([bx, by, bw, bh]) => x >= bx - m && x <= bx + bw + m && y >= by - m && y <= by + bh + m);
    setInteractive(!!pressed || inBox(2));
    near = !!pressed || inBox(140);
  }
  setTimeout(pollCursor, near ? RATES.fast : (RATES[pollRate] || 125));
}
ipcMain.on('hitbox', (_e, boxes) => {
  hitboxes = Array.isArray(boxes) ? boxes.slice(0, 4).filter((b) => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite)) : [];
});
ipcMain.on('drag', (_e, on) => { pressed = on ? Date.now() : 0; if (on) setInteractive(true); });

/* ---------- tray ---------- */
let focusUntil = 0;
function trayMenu() {
  const focusing = focusUntil > Date.now();
  return Menu.buildFromTemplate([
    { label: 'Open Rafiq', click: () => openApp() },
    { label: `Talk to ${settings.name}`, click: () => openPanel('talk') },
    { label: 'Look at my screen', click: () => lookAtScreen().catch((e) => toOverlay('say', e.message)) },
    { label: settings.movement === 'stay' ? 'Let her walk around' : 'Stay in one place', click: () => setSettings({ movement: settings.movement === 'stay' ? 'walk' : 'stay' }) },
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
    {
      label: 'I’m doing…', submenu: [['auto', 'Let her guess'], ['study', 'Study'], ['work', 'Work'], ['fun', 'Fun (movies, games: no study talk)'], ['life', 'Life stuff (chores, errands)']]
        .map(([k, l]) => ({ label: l, type: 'radio', checked: settings.mode === k, click: () => setSettings({ mode: k }) })),
    },
    { label: 'Settings', click: () => openPanel('look') },
    { type: 'separator' },
    { label: 'Study (in the app)', click: () => openApp('study') },
    { label: 'Notes', click: () => openApp('notes') },
    { type: 'separator' },
    ...(settings.visible === false || hideUntil > Date.now()
      ? [{ label: `Show ${settings.name}` + (hideUntil > Date.now() && settings.visible !== false ? ` (hidden until ${new Date(hideUntil).toTimeString().slice(0, 5)})` : ''), accelerator: HIDE_KEY, click: () => toggleHidden() }]
      : [
        { label: `Hide ${settings.name}`, accelerator: HIDE_KEY, click: () => toggleHidden() },
        { label: 'Hide for 1 hour', click: () => hideFor(3600000) },
      ]),
    { label: 'Open Rafiq in the browser', click: () => shell.openExternal(SITE + '/app/') },
    ...(updateReady ? [{ type: 'separator' }, { label: `Restart to update (${updateReady})`, click: () => installUpdate() }] : []),
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
}
/* ---------- updates (installer version only; the Microsoft Store updates its own copy) ----------
   Checks the "Rafiq for Windows (latest)" release a minute after start and every 6 hours, downloads
   quietly, then installs when you quit, pick "Restart to update", or after 15 idle minutes. */
let updater = null, updateReady = null;
function installUpdate() {
  if (!updater || !updateReady) return;
  try { updater.quitAndInstall(true, true); } catch {}
}
function setupUpdates() {
  if (!app.isPackaged || process.windowsStore || process.platform !== 'win32') return;
  try { ({ autoUpdater: updater } = require('electron-updater')); } catch { return; }
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true;
  updater.logger = null;
  updater.on('error', () => {}); // offline or no release yet: try again later
  updater.on('update-downloaded', (info) => {
    updateReady = (info && info.version) || 'new';
    if (tray) tray.setContextMenu(trayMenu());
    toOverlay('say', `I got a little update (${updateReady})! It installs next time you restart me.`);
  });
  const check = () => { if (!updateReady) updater.checkForUpdates().catch(() => {}); };
  setTimeout(check, 60000);
  setInterval(check, 6 * 3600000);
  // install quietly when you're away: 15 idle minutes, and not during focus
  setInterval(() => {
    if (updateReady && focusUntil < Date.now() && powerMonitor.getSystemIdleTime() > 900) installUpdate();
  }, 60000);
}

function createTray() {
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, 'icons', process.platform === 'win32' ? 'tray-32.png' : 'tray-16.png')));
  tray.setToolTip(settings.name);
  tray.setContextMenu(trayMenu());
  tray.on('click', () => openApp());
}
function setFocus(minutes) {
  if (minutes && focusUntil < Date.now()) learn('focus');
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
  if (s && s.appFocus && focusUntil < s.appFocus.until) { if (focusUntil < Date.now()) learn('focus'); focusUntil = s.appFocus.until; broadcast('focus', { until: focusUntil, minutes: Math.round((focusUntil - Date.now()) / 60000), fromApp: true }); }
}

/* your notes (written in the app): she sees the titles, plus the text of the few that match your question */
const NOTE_STOP = new Set('the and for with what how why when this that you your are can about from have will would should could please explain tell give make some into just like then than there their them they was were been being does did done more most also only very much many which who whom where help need want know'.split(' '));
const normNote = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
function notesContext(message) {
  const notes = ((docs.notes && docs.notes.value) || []).filter((n) => n && typeof n.body === 'string');
  if (!notes.length) return [];
  const out = [`notes (${notes.length}): ` + notes.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 20).map((n) => `${n.title || 'Untitled'}${n.category ? ' #' + n.category : ''}`).join('; ')];
  const ws = [...new Set(normNote(message).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !NOTE_STOP.has(w)))];
  const wants = /\bnotes?\b|ملاحظ|نوت/i.test(message);
  const picked = notes.map((n) => {
    const title = normNote(`${n.title} ${n.category}`), body = normNote(n.body);
    let score = 0;
    for (const w of ws) score += (title.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
    if (n.pinned) score += 0.5;
    if (wants) score += 0.25 + (n.updatedAt || 0) / 1e14;
    return { n, score };
  }).filter((x) => x.score >= 1 || (wants && x.score > 0)).sort((a, b) => b.score - a.score).slice(0, 3);
  if (!picked.length) return out;
  const each = Math.floor(3000 / picked.length);
  out.push("relevant notes (the user's own writing):");
  for (const { n } of picked) out.push(`--- ${n.title || 'Untitled'} [${n.kind}${n.category ? ', ' + n.category : ''}]\n${n.body.slice(0, each)}`);
  return out;
}
function youLine() {
  const y = aboutYou();
  return `companion_gender=${(settings.look && settings.look.gender) || 'female'} user_gender=${y.gender} (use correct Arabic grammar for both)` +
    (y.major ? ` major=${y.major}` : '') + (y.job ? ` job=${y.job}` : '') + (y.role ? ` role=${y.role}` : '') +
    ` mode=${settings.mode}${settings.mode === 'fun' || settings.mode === 'life' ? ' (not studying right now: don’t push study unless asked)' : ''}`;
}
function agentContext(message = '') {
  const s = summary() || {};
  const now = new Date();
  return [
    `today=${now.toISOString().slice(0, 10)} ${now.toLocaleDateString('en', { weekday: 'long' })} ${now.toTimeString().slice(0, 5)}`,
    `client=desktop pixel companion named ${settings.name}. Keep replies short and playful (1-3 sentences) unless asked a real question.`,
    `user dialects she speaks: ${settings.dialects.join(',')} (en=English slang, ps=Palestinian, eg=Egyptian, gulf, shami=Syrian/Lebanese, jo=Jordanian, iq=Iraqi, ma=Moroccan, fusha=formal). Reply in the user's language; mix in their dialects naturally.`,
    `city=${cityName()} weather=${weather ? `${weather.temp}C ${weather.kind}` : 'unknown'}`,
    `name=${s.name || '-'} sparks=${s.sparks || 0} focus=${focusUntil > Date.now() ? 'running' : 'idle'}`,
    youLine(),
    'tasks (id|title|space|due):',
    ...openTasks().slice(0, 15).map((t) => `${t.id}|${t.title}|${t.space}${t.due ? '|due ' + t.due : ''}${t.scheduledFor ? '|on ' + t.scheduledFor : ''}`),
    ...notesContext(message),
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
    } else if (a.name === 'add_note' && (i.title || i.body)) {
      const list = ((docs.notes && docs.notes.value) || []).slice();
      if (list.length < 500) {
        const now = Date.now();
        list.push({ id: uid(), title: String(i.title || '').slice(0, 140), body: String(i.body || '').slice(0, 20000), category: String(i.category || '').trim().slice(0, 40),
          kind: ['subject', 'meeting', 'work', 'personal', 'other'].includes(i.kind) ? i.kind : 'other', pinned: false, createdAt: now, updatedAt: now });
        await putDoc('notes', list);
        notes.push('📝 ' + String(i.title || 'Note'));
      }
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
const cityName = () => (settings.city && settings.city.name) || 'your city';
async function locateCity() { // rough location from our own server (no other company); you can change it
  const r = await fetch(API + 'geo', { signal: AbortSignal.timeout(10000) });
  const j = await r.json();
  if (!j || !j.name || !Number.isFinite(j.lat)) throw new Error('Could not find your location.');
  return { name: String(j.name).slice(0, 60), lat: j.lat, lon: j.lon, auto: true };
}
ipcMain.handle('city:search', async (_e, q) => {
  const name = String(q || '').trim().slice(0, 60);
  if (name.length < 2) return [];
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(10000) });
  const j = await r.json();
  return (j.results || []).map((x) => ({ name: x.name, lat: x.latitude, lon: x.longitude, where: [x.admin1, x.country].filter(Boolean).join(', ') }));
});
ipcMain.handle('city:set', async (_e, c) => {
  if (c === 'auto') setSettings({ city: await locateCity() });
  else if (c && c.name && Number.isFinite(c.lat) && Number.isFinite(c.lon)) setSettings({ city: { name: String(c.name).slice(0, 60), lat: c.lat, lon: c.lon, chosen: true } });
  clearTimeout(weatherTimer); fetchWeather();
  return settings.city;
});
let weatherTimer = null;
async function fetchWeather() {
  try {
    if (!settings.city) setSettings({ city: await locateCity() });
    const { lat, lon } = settings.city;
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=auto`, { signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const code = j.current.weather_code, temp = Math.round(j.current.temperature_2m);
    const kind = [51, 53, 55, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code) ? 'rain' : [71, 73, 75, 77, 85, 86].includes(code) ? 'snow' : temp <= 10 ? 'cold' : temp >= 30 ? 'hot' : 'clear';
    const sky = [45, 48].includes(code) ? 'fog' : [2, 3].includes(code) ? 'cloudy' : 'clear';
    weather = { temp, kind, code, sky, wind: Math.round(j.current.wind_speed_10m || 0), isDay: !!j.current.is_day, city: cityName() };
    toOverlay('weather', weather);
  } catch { /* offline: try again later */ }
  weatherTimer = setTimeout(fetchWeather, 30 * 60000);
}

/* ---------- breaks: count active minutes from system idle time ---------- */
let activeMin = 0;
/* ---------- missing you, habits, hyperfocus ---------- */
const SEEN_FILE = () => path.join(app.getPath('userData'), 'seen.json');
const HABITS_FILE = () => path.join(app.getPath('userData'), 'habits.json');
let lastSeen = 0, runMin = 0, habits = null;
function loadSeen() { try { lastSeen = Number(JSON.parse(fs.readFileSync(SEEN_FILE(), 'utf8')).at) || 0; } catch { lastSeen = 0; } }
function markSeen() {
  const now = Date.now(), gap = lastSeen ? now - lastSeen : 0, H = 3600000;
  // back after a while: she missed you (once per return)
  const key = gap >= 7 * 24 * H ? 'missWeek' : gap >= 3 * 24 * H ? 'missDays' : gap >= 24 * H ? 'missDay' : gap >= 4 * H ? 'missHours' : null;
  if (key) setTimeout(() => toOverlay('moment', { key, vars: { days: Math.round(gap / (24 * H)) } }), 4000);
  lastSeen = now;
  try { fs.writeFileSync(SEEN_FILE(), JSON.stringify({ at: now })); } catch {}
}
const emptyHabits = () => ({ v: 1, since: Date.now(), active: {}, focus: {} }); // "dow-hour" -> minutes / focus starts
function loadHabits() { try { habits = JSON.parse(fs.readFileSync(HABITS_FILE(), 'utf8')); } catch { habits = null; } if (!habits || habits.v !== 1) habits = emptyHabits(); }
let habitsDirty = false;
function saveHabits() {
  if (!habitsDirty) return; habitsDirty = false;
  try { fs.writeFileSync(HABITS_FILE(), JSON.stringify(habits)); } catch {}
  if (settings.syncHabits && account) putDoc('habits', habits).catch(() => {});
}
function habitsChanged() { if (tray) tray.setContextMenu(trayMenu()); }
const slot = (d = new Date()) => `${d.getDay()}-${d.getHours()}`;
function learn(kind) {
  if (settings.learnHabits === false || !habits) return;
  const k = slot();
  habits[kind][k] = (habits[kind][k] || 0) + 1;
  habitsDirty = true;
}
/** the hours you usually study (3+ focus sessions started in that weekday-hour, or lots of activity) */
function habitSummary() {
  if (!habits) return { slots: [], days: 0 };
  const days = Math.max(1, Math.round((Date.now() - habits.since) / 86400000));
  const slots = Object.entries(habits.focus).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => { const [d, h] = k.split('-').map(Number); return { day: d, hour: h, n }; });
  return { slots, days, activeHours: Object.values(habits.active).reduce((a, b) => a + b, 0) / 60 | 0 };
}
function habitNudge() {
  if (settings.learnHabits === false || !habits || focusUntil > Date.now() || !effVisible()) return;
  const n = habits.focus[slot()] || 0, d = new Date();
  if (n < 3 || d.getMinutes() > 20) return; // early in an hour you usually study in
  const day = d.toDateString();
  if (habits.nudged === day + d.getHours() || habits.nudgedDay === day) return;
  habits.nudgedDay = day; habits.nudged = day + d.getHours(); habitsDirty = true;
  toOverlay('moment', { key: 'habitStudy', vars: { time: `${String(d.getHours()).padStart(2, '0')}:00` } });
}
function trackActivity() {
  const idle = powerMonitor.getSystemIdleTime();
  if (idle < 60) { markSeen(); learn('active'); runMin++; habitNudge(); }
  if (idle >= 300) runMin = 0;
  // hyperfocus guard: 90 minutes without a 5-minute break (focus or not), then every 45 more
  if (settings.hyperGuard !== false && runMin >= 90 && (runMin - 90) % 45 === 0) toOverlay('moment', { key: 'hyperfocus', vars: { min: runMin } });
  if (idle >= 300) activeMin = 0; // away for 5+ minutes: that was a break
  else if (idle < 60) activeMin++;
  if (settings.breakEvery && activeMin >= settings.breakEvery && focusUntil < Date.now()) {
    toOverlay('moment', { key: 'breakTime', vars: { min: activeMin } });
    activeMin = 0;
  }
}

function pushState() {
  toOverlay('account', summary());
  if (fresh) toOverlay('fresh', fresh);
  if (lastApp) toOverlay('app', { ...lastApp, comments: settings.screenComments !== false });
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
        away: awayUntil > Date.now(), allowVisits: settings.allowVisits !== false && effVisible(), // no visits while she's hidden
        companion: settings.name, look: settings.look, outfit: settings.outfit === 'auto' ? 'usual' : settings.outfit,
      }),
    });
    for (const v of r.visitors || []) { toOverlay('visitor', v); setTimeout(refreshAccount, 3000); }
    for (const b of r.returned || []) {
      if (b.status !== 'done') awayUntil = 0;
      toOverlay('visit-back', b);
      if (b.refund) setTimeout(refreshAccount, 2000);
    }
  } catch { /* offline: try next minute */ }
}
ipcMain.handle('friends:list', async () => { const r = await api('friends'); return { ...r, sparks: (summary() || {}).sparks || 0, allowVisits: settings.allowVisits !== false }; });
ipcMain.handle('friends:add', (_e, code) => api('friends/add', { method: 'POST', body: JSON.stringify({ code: String(code || '') }) }));
ipcMain.handle('friends:accept', (_e, id) => api('friends/accept', { method: 'POST', body: JSON.stringify({ id: String(id) }) }));
ipcMain.handle('friends:decline', (_e, id) => api('friends/decline', { method: 'POST', body: JSON.stringify({ id: String(id) }) }));
ipcMain.handle('visit:respond', async (_e, { id, accept }) => {
  const r = await api('visits/respond', { method: 'POST', body: JSON.stringify({ id: String(id), accept: !!accept }) });
  setTimeout(refreshAccount, 1500);
  return r;
});
ipcMain.handle('rewards:redeem', async (_e, code) => {
  if (!account) throw new Error('Sign in first (Account tab).');
  const r = await api('rewards/redeem', { method: 'POST', body: JSON.stringify({ code: String(code || '').slice(0, 40) }) });
  await refreshAccount();
  return r;
});
ipcMain.handle('screen:look', () => lookAtScreen());
ipcMain.handle('friends:remove', (_e, id) => api('friends/' + encodeURIComponent(String(id)), { method: 'DELETE' }));
ipcMain.handle('friends:report', (_e, r) => api('friends/report', { method: 'POST', body: JSON.stringify({ id: String((r && r.id) || ''), reason: String((r && r.reason) || 'other'), note: String((r && r.note) || '').slice(0, 300) }) }));
ipcMain.handle('visit:go', async (_e, { to, message }) => {
  if (focusUntil > Date.now()) throw new Error('Finish your focus session first, then go visiting!');
  if (awayUntil > Date.now()) throw new Error(`${settings.name} is already out visiting.`);
  const r = await api('visits', { method: 'POST', body: JSON.stringify({ to: String(to), message: String(message || '').slice(0, 80) }) });
  awayUntil = Date.now() + (r.knockMs || 0) + r.stayMs; // she knocks, and comes home early if they say not now
  toOverlay('away', { to: r.to, until: awayUntil });
  await refreshAccount();
  return r;
});

/* ---------- the Rafiq app inside the desktop app (one download: app + character) ---------- */
const APP_TABS = ['today', 'plan', 'study', 'notes', 'friends', 'me'];
function openApp(tab) {
  const hash = APP_TABS.includes(tab) ? '#' + tab : '';
  if (appWin && !appWin.isDestroyed()) {
    if (appWin.isMinimized()) appWin.restore();
    if (hash) appWin.webContents.executeJavaScript(`location.hash = ${JSON.stringify(hash)}`).catch(() => {});
    appWin.show(); appWin.focus(); return;
  }
  const wa = screen.getPrimaryDisplay().workArea;
  const w = Math.min(1180, wa.width - 80), h = Math.min(820, wa.height - 60);
  appWin = new BrowserWindow({
    width: w, height: h, x: wa.x + Math.round((wa.width - w) / 2), y: wa.y + Math.round((wa.height - h) / 2),
    title: 'Rafiq', icon: path.join(__dirname, 'icons', 'tray-32.png'), autoHideMenuBar: true, show: false, backgroundColor: '#f6f1e7',
    webPreferences: { preload: path.join(__dirname, 'app-preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  appWin.setMenu(null);
  appWin.loadURL(SITE + '/app/' + hash);
  appWin.once('ready-to-show', () => appWin.show());
  appWin.on('closed', () => { appWin = null; });
  // only the Rafiq site opens inside; every other link goes to the browser
  appWin.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  appWin.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(SITE + '/')) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); } });
}
const fromApp = (e) => { try { return new URL(e.senderFrame.url).origin === SITE; } catch { return false; } };
// the web app tells us when you sign in or out, so the character uses the same account
ipcMain.handle('desk:account', async (e, a) => {
  if (!fromApp(e)) return false;
  if (a && typeof a.token === 'string' && a.user && a.user.id) {
    if (account && account.token === a.token) return true;
    account = { token: a.token.slice(0, 2000), user: { id: String(a.user.id), email: String(a.user.email || ''), name: String(a.user.name || '') } };
    saveAccount(); await refreshAccount(); broadcast('account-changed', publicAccount()); heartbeat();
  } else if (a === null && account) {
    account = null; docs = {}; saveAccount(); toOverlay('account', null); broadcast('account-changed', null);
  }
  return true;
});
ipcMain.handle('desk:token', (e) => (fromApp(e) && account ? { token: account.token, user: account.user } : null));
ipcMain.handle('desk:state', (e) => (fromApp(e) ? { visible: settings.visible !== false, name: settings.name, movement: settings.movement, version: app.getVersion() } : null));
ipcMain.on('desk:set', (e, patch) => {
  if (!fromApp(e) || !patch) return;
  const p = {};
  if (typeof patch.visible === 'boolean') p.visible = patch.visible;
  if (['walk', 'stay'].includes(patch.movement)) p.movement = patch.movement;
  setSettings(p);
});
ipcMain.on('desk:panel', (e, tab) => { if (fromApp(e)) openPanel(typeof tab === 'string' ? tab : 'look'); });
ipcMain.on('desk:synced', (e) => { if (fromApp(e)) refreshAccount(); });

/* ---------- screen awareness ---------- */
let lastApp = null;
function startScreenWatch() {
  screenwatch.start({
    resourcesPath: process.resourcesPath, isPackaged: app.isPackaged, appDir: __dirname, screen,
    getOverlayBounds: () => (geometry ? geometry.bounds : null),
    onChange: (a) => onScreenApp(a),
  });
}
function onScreenApp(a) {
  if (a.cat === 'own') return;
  const full = !!a.fullscreen && settings.quietFullscreen !== false;
  if (full !== fsHidden) { fsHidden = full; refreshHidden(); }
  lastApp = a;
  toOverlay('app', { ...a, comments: settings.screenComments !== false });
}
// "Look at my screen": only when you ask. One screenshot goes to the Rafiq server for a reply, nothing is stored.
let lookBusy = false;
async function lookAtScreen() {
  if (!account) throw new Error('Sign in on the Account tab so I can look at your screen.');
  if (lookBusy) return { text: '' };
  lookBusy = true;
  try {
    toOverlay('moment', { key: 'looking' });
    const d = screen.getPrimaryDisplay();
    const scale = Math.min(1, 1280 / d.size.width);
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: Math.round(d.size.width * scale), height: Math.round(d.size.height * scale) } });
    const src = sources.find((x) => x.display_id === String(d.id)) || sources[0];
    if (!src || src.thumbnail.isEmpty()) throw new Error('I couldn’t see your screen this time.');
    const image = 'data:image/jpeg;base64,' + src.thumbnail.toJPEG(70).toString('base64');
    const r = await api('look', { method: 'POST', timeout: 60000, body: JSON.stringify({ image, context: `Her name is ${settings.name}. User dialects: ${settings.dialects.join(',')}.` }) });
    const text = String(r.text || '').slice(0, 300);
    if (text) toOverlay('say-live', text);
    return { text };
  } finally { lookBusy = false; }
}

/* ---------- fresh lines: once a day she asks for new things to say, so she doesn't repeat herself ---------- */
const FRESH_FILE = () => path.join(app.getPath('userData'), 'fresh-lines.json');
let fresh = null;
async function refreshLines() {
  const today = new Date().toISOString().slice(0, 10);
  if (!fresh) { try { fresh = JSON.parse(fs.readFileSync(FRESH_FILE(), 'utf8')); } catch { fresh = null; } }
  const gk = `${(settings.look && settings.look.gender) || 'female'}/${aboutYou().gender}`;
  if (fresh && fresh.day === today && (fresh.gk || 'female/female') === gk) { toOverlay('fresh', fresh); return; }
  if (!account) { if (fresh) toOverlay('fresh', fresh); return; }
  try {
    const month = new Date().toLocaleDateString('en', { month: 'long' });
    const r = await api('ai', {
      method: 'POST', timeout: 60000, body: JSON.stringify({
        quick: true, json: true,
        prompt: `Write fresh lines for "${settings.name}", a tiny pixel study buddy living on a student's taskbar in ${cityName()} (it's ${month}). Dialects to use, mixed: ${settings.dialects.join(', ')} (en=English Gen-Z slang, ps=Palestinian, eg=Egyptian, gulf, shami=Syrian/Lebanese, jo=Jordanian, iq=Iraqi, ma=Moroccan, fusha=formal Arabic). Write Arabic in Arabic script.
${youLine()}. In Arabic, use the right forms: the buddy is ${(settings.look && settings.look.gender) === 'male' ? 'a boy (masculine for himself)' : 'a girl (feminine for herself)'}, the user is ${aboutYou().gender === 'male' ? 'a boy (address him in masculine)' : 'a girl (address her in feminine)'}.${aboutYou().major || aboutYou().job ? ' Some lines can mention their field (' + (aboutYou().major || aboutYou().job) + ').' : ''}
Return JSON {"idle":[20 short random thoughts/observations],"jokes":[12 clean, short jokes or puns, student or Arab-family humour],"cheer":[10 tiny encouragements for studying]}. Each item under 90 characters. Warm, funny, never mean, no emojis spam (max one), no repeats.`,
      }),
    });
    const j = JSON.parse(String(r.text || '').replace(/^```(json)?|```$/g, '').trim());
    const clean = (a) => (Array.isArray(a) ? a : []).map((x) => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, 30);
    fresh = { day: today, gk, idle: clean(j.idle), jokes: clean(j.jokes), cheer: clean(j.cheer) };
    fs.writeFileSync(FRESH_FILE(), JSON.stringify(fresh));
    toOverlay('fresh', fresh);
  } catch { if (fresh) toOverlay('fresh', fresh); }
}

/* ---------- IPC (only these channels exist; see preload.js) ---------- */
ipcMain.on('mouse', (_e, on) => setInteractive(!!on)); // older overlay pages
ipcMain.on('poll-rate', (_e, rate) => { if (RATES[rate]) pollRate = rate; });
ipcMain.handle('settings:get', (e) => (win && e.sender === win.webContents ? overlaySettings() : settings));
ipcMain.on('settings:set', (_e, patch) => setSettings(patch));
ipcMain.handle('power:get', () => ({ onBattery: powerMonitor.isOnBatteryPower ? powerMonitor.isOnBatteryPower() : false }));
ipcMain.handle('idle:get', () => powerMonitor.getSystemIdleTime());
ipcMain.on('panel:open', (_e, tab) => openPanel(typeof tab === 'string' ? tab : 'talk'));
ipcMain.on('feed', (_e, f) => toOverlay('feed', typeof f === 'string' ? { key: f, who: 'me' } : { key: String((f && f.key) || ''), who: String((f && f.who) || 'me') }));
ipcMain.on('buddy:call', (_e, b) => toOverlay('buddy', b && typeof b === 'object' ? { id: String(b.id), treat: !!b.treat } : String(b)));
ipcMain.on('scene:preview', (_e, k) => toOverlay('scene-preview', typeof k === 'string' ? k : null));
ipcMain.on('say', (_e, text) => toOverlay('say', String(text).slice(0, 1500)));
ipcMain.on('focus:set', (_e, minutes) => setFocus(Math.max(0, Math.min(120, Number(minutes) || 0))));
ipcMain.handle('focus:get', () => ({ until: focusUntil }));
ipcMain.handle('habits:get', () => ({ ...habitSummary(), learn: settings.learnHabits !== false, sync: !!settings.syncHabits }));
ipcMain.handle('habits:erase', async () => {
  habits = emptyHabits(); habitsDirty = false;
  try { fs.unlinkSync(HABITS_FILE()); } catch {}
  if (account) { try { await api('sync/habits', { method: 'DELETE' }); } catch {} }
  return habitSummary();
});
ipcMain.handle('account:get', () => ({ account: publicAccount(), summary: summary() }));
ipcMain.handle('account:login', async (_e, { email, password, name, signup }) => {
  const r = await api(signup ? 'auth/signup' : 'auth/login', { method: 'POST', body: JSON.stringify(signup ? { name, email, password } : { email, password }) });
  account = { token: r.token, user: r.user };
  saveAccount();
  await refreshAccount();
  broadcast('account-changed', publicAccount());
  toOverlay('moment', { key: 'linked' });
  heartbeat(); refreshLines();
  if (appWin && !appWin.isDestroyed()) appWin.webContents.reload(); // the app picks up the same sign-in
  return { account: publicAccount(), summary: summary() };
});
ipcMain.handle('account:logout', () => { account = null; docs = {}; saveAccount(); toOverlay('account', null); broadcast('account-changed', null); return true; });
ipcMain.handle('agent:ask', async (_e, { message, history }) => {
  if (!account) throw new Error('Sign in to your Rafiq account to chat with me (Account tab).');
  try { await pullDocs(); } catch {}
  const r = await api('agent', { method: 'POST', timeout: 60000, body: JSON.stringify({ message: String(message).slice(0, 4000), history: (history || []).slice(-6), context: agentContext(String(message)) }) });
  const notes = await runActions(r.actions);
  toOverlay('account', summary());
  return { text: r.text || '', notes };
});
ipcMain.handle('tts', async (_e, args) => tts(args || {}));
ipcMain.on('open:web', (_e, tab) => openApp(typeof tab === 'string' ? tab : undefined));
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
  setTimeout(refreshLines, 8000);
  setInterval(refreshLines, 3 * 3600000);
  setInterval(() => toOverlay('idle', powerMonitor.getSystemIdleTime()), 30000);
  setupUpdates();
  registerShortcut();
  loadSeen(); loadHabits(); markSeen();
  setInterval(saveHabits, 10 * 60000);
  powerMonitor.on('resume', () => setTimeout(markSeen, 3000));
  powerMonitor.on('unlock-screen', () => setTimeout(markSeen, 3000));
  startScreenWatch();
  // first run: open the app window so the app and the character feel like one thing
  const firstRun = path.join(app.getPath('userData'), 'first-run-done');
  if (!fs.existsSync(firstRun) && !process.argv.includes('--hidden')) { openApp(); try { fs.writeFileSync(firstRun, '1'); } catch {} }
  screen.on('display-metrics-changed', fitWindow);
  screen.on('display-added', fitWindow);
  screen.on('display-removed', fitWindow);
  powerMonitor.on('on-battery', () => toOverlay('power', { onBattery: true }));
  powerMonitor.on('on-ac', () => toOverlay('power', { onBattery: false }));
});
app.on('second-instance', () => openApp());
if (process.env.RAFIQ_TEST === '1') global.__rafiq = { hideFor, toggleHidden, onScreenApp, effVisible, learn, habitSummary, habitNudge, markSeen, setSeen: (t) => { lastSeen = t; }, setRun: (n) => { runMin = n; }, trackActivity, youLine, aboutYou, overlaySettings, trayLabels: () => trayMenu().items.map((m) => m.label) }; // automated checks only
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} try { saveHabits(); } catch {} });
app.on('window-all-closed', (e) => e.preventDefault()); // closing the panel keeps Rafiq running
