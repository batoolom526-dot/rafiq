/* main.js: the main process. One transparent, click-through overlay window over the primary
   display, a tray icon, settings in userData/settings.json, cursor polling, power state. */
const { app, BrowserWindow, screen, ipcMain, Tray, Menu, nativeImage, powerMonitor } = require('electron');
const fs = require('fs');
const path = require('path');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'win32') app.setAppUserModelId('com.rafiq.app');
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- settings ---------- */
const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = {
  name: 'Rafiq',
  look: { gender: 'female', skin: 'light', hijab: true, hijabColor: '#f3f0e8', hair: 'black', hairStyle: 'long', eyes: 'brown', glasses: false, beard: false },
  outfit: 'auto',
  chatty: 'normal', // quiet | normal | chatty
  sounds: true,
  localLines: true,
  visible: true,
  city: { name: 'Bethlehem', lat: 31.7054, lon: 35.2024 },
  weekend: [4, 5], // Thursday, Friday
};
let settings = { ...DEFAULTS };
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch { settings = { ...DEFAULTS }; }
}
function saveSettings() {
  try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2)); } catch (e) { console.error('settings save failed', e); }
}

/* ---------- overlay window ---------- */
let win = null;
let tray = null;
let geometry = null;

function computeGeometry() {
  const d = screen.getPrimaryDisplay();
  // everything in DIP coordinates (Electron handles 125% / 150% scaling)
  geometry = { bounds: d.bounds, workArea: d.workArea, scaleFactor: d.scaleFactor };
  return geometry;
}

function fitWindow() {
  const g = computeGeometry();
  if (!win) return;
  win.setBounds(g.bounds);
  win.webContents.send('geometry', {
    width: g.bounds.width,
    height: g.bounds.height,
    floor: g.workArea.y + g.workArea.height - g.bounds.y, // top of the taskbar, in window coordinates
    left: g.workArea.x - g.bounds.x,
    right: g.workArea.x + g.workArea.width - g.bounds.x,
    scaleFactor: g.scaleFactor,
  });
}

function createWindow() {
  const g = computeGeometry();
  win = new BrowserWindow({
    x: g.bounds.x, y: g.bounds.y, width: g.bounds.width, height: g.bounds.height,
    transparent: true, backgroundColor: '#00000000', frame: false, hasShadow: false,
    focusable: false, skipTaskbar: true, resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, alwaysOnTop: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => { win.showInactive(); fitWindow(); });
  win.webContents.on('did-finish-load', fitWindow);
}

/* ---------- cursor polling (page can't see the mouse while click-through) ---------- */
const RATES = { fast: 16, normal: 125, idle: 1000 };
let pollRate = 'normal';
let lastCursor = { x: -1, y: -1 };
function pollCursor() {
  if (win && !win.isDestroyed() && geometry) {
    const p = screen.getCursorScreenPoint();
    const x = p.x - geometry.bounds.x, y = p.y - geometry.bounds.y;
    if (x !== lastCursor.x || y !== lastCursor.y) {
      lastCursor = { x, y };
      win.webContents.send('cursor', lastCursor);
    }
  }
  setTimeout(pollCursor, RATES[pollRate] || 125);
}

/* ---------- tray ---------- */
function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, 'icons', process.platform === 'win32' ? 'tray-32.png' : 'tray-16.png'));
  tray = new Tray(icon);
  tray.setToolTip(settings.name);
  const menu = () => Menu.buildFromTemplate([
    { label: 'Open panel', click: () => win && win.webContents.send('tray', 'panel') },
    { label: settings.visible ? `Hide ${settings.name}` : `Show ${settings.name}`, click: () => { settings.visible = !settings.visible; saveSettings(); win.webContents.send('settings', settings); tray.setContextMenu(menu()); } },
    { type: 'separator' },
    { label: 'Quit', click: () => app.quit() },
  ]);
  tray.setContextMenu(menu());
  tray.on('click', () => win && win.webContents.send('tray', 'panel'));
}

/* ---------- IPC (only these channels exist; see preload.js) ---------- */
ipcMain.on('mouse', (_e, interactive) => { if (win) win.setIgnoreMouseEvents(!interactive, { forward: true }); });
ipcMain.on('poll-rate', (_e, rate) => { if (RATES[rate]) pollRate = rate; });
ipcMain.handle('settings:get', () => settings);
ipcMain.on('settings:set', (_e, patch) => { if (patch && typeof patch === 'object') { settings = { ...settings, ...patch }; saveSettings(); } });
ipcMain.handle('power:get', () => ({ onBattery: powerMonitor.isOnBatteryPower ? powerMonitor.isOnBatteryPower() : false }));
ipcMain.handle('idle:get', () => powerMonitor.getSystemIdleTime());
ipcMain.on('quit', () => app.quit());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  loadSettings();
  createWindow();
  createTray();
  pollCursor();
  screen.on('display-metrics-changed', fitWindow);
  screen.on('display-added', fitWindow);
  screen.on('display-removed', fitWindow);
  powerMonitor.on('on-battery', () => win && win.webContents.send('power', { onBattery: true }));
  powerMonitor.on('on-ac', () => win && win.webContents.send('power', { onBattery: false }));
});
app.on('second-instance', () => win && win.webContents.send('tray', 'panel'));
app.on('window-all-closed', () => app.quit());
