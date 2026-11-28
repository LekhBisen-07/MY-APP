const { app, BrowserWindow, ipcMain, Menu, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

const APP_NAME = 'MyApp Test';
const ACCENT = '#0d9488';
const TITLE_BAR_HEIGHT = 64;

let win = null;

// Only one copy of the app runs at a time. Opening it again focuses the existing window.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  start();
}

function userFile(name) {
  return path.join(app.getPath('userData'), name);
}

function logFile() {
  return userFile('app.log');
}

function log(level, ...args) {
  const msg = args
    .map(a => (a instanceof Error ? (a.stack || a.message) : typeof a === 'object' ? JSON.stringify(a) : String(a)))
    .join(' ');
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${msg}\n`;
  try {
    fs.appendFileSync(logFile(), line);
  } catch (_) {}
  if (!app.isPackaged) console.log(line.trim());
}

function sendStatus(status, data) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('update-status', { status, data: data || {} });
  }
}

function openExternal(url) {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      shell.openExternal(u.toString());
    }
  } catch (_) {}
}

function loadWindowState() {
  try {
    return JSON.parse(fs.readFileSync(userFile('window-state.json'), 'utf8'));
  } catch (_) {
    return { width: 1000, height: 680 };
  }
}

function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  try {
    fs.writeFileSync(userFile('window-state.json'), JSON.stringify(win.getNormalBounds()));
  } catch (err) {
    log('warn', 'Could not save window state', err);
  }
}

function createWindow() {
  const state = loadWindowState();
  const isWindows = process.platform === 'win32';

  win = new BrowserWindow({
    x: state.x,
    y: state.y,
    width: state.width,
    height: state.height,
    minWidth: 720,
    minHeight: 520,
    title: APP_NAME,
    backgroundColor: '#f4f6fb',
    show: false,
    // In development the window needs the icon explicitly. Installed builds use the .exe icon.
    icon: app.isPackaged ? undefined : path.join(__dirname, 'build', 'icon.ico'),
    // Windows: the app header becomes the title bar. Native min/max/close buttons match the accent colour.
    ...(isWindows
      ? {
          titleBarStyle: 'hidden',
          titleBarOverlay: { color: ACCENT, symbolColor: '#ffffff', height: TITLE_BAR_HEIGHT }
        }
      : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  win.once('ready-to-show', () => win.show());
  win.on('close', saveWindowState);
  win.on('closed', () => {
    win = null;
  });

  // Links that try to open a new window go to the system browser instead.
  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) {
      event.preventDefault();
      openExternal(url);
    }
  });

  // Keyboard shortcuts that used to live in the menu bar.
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    if (key === 'f12' || (input.control && input.shift && key === 'i')) {
      win.webContents.toggleDevTools();
    }
    if (input.control && key === 'r') {
      win.webContents.reload();
    }
  });

  win.loadFile(path.join(__dirname, 'index.html'));
}

async function checkForUpdates() {
  if (!app.isPackaged) {
    sendStatus('dev', { message: 'Updates are disabled in development mode. Install the built app to test updates.' });
    return 'dev-mode';
  }
  try {
    await autoUpdater.checkForUpdates();
    return 'ok';
  } catch (err) {
    log('error', 'Update check failed', err);
    sendStatus('error', { message: err.message });
    return 'error';
  }
}

function showAbout() {
  dialog.showMessageBox(win, {
    type: 'info',
    title: 'About',
    message: `${app.getName()} ${app.getVersion()}`,
    detail: `Electron ${process.versions.electron}\nChromium ${process.versions.chrome}\nNode ${process.versions.node}`,
    buttons: ['OK']
  });
}

function registerUpdateEvents() {
  autoUpdater.on('checking-for-update', () => sendStatus('checking'));
  autoUpdater.on('update-available', info => sendStatus('available', { version: info.version }));
  autoUpdater.on('update-not-available', () => sendStatus('none', { version: app.getVersion() }));
  autoUpdater.on('download-progress', p =>
    sendStatus('progress', { percent: Math.round(p.percent), speed: p.bytesPerSecond })
  );
  autoUpdater.on('update-downloaded', info => sendStatus('downloaded', { version: info.version }));
  autoUpdater.on('error', err => {
    log('error', 'Updater error', err);
    sendStatus('error', { message: err.message });
  });
}

function registerIpc() {
  ipcMain.handle('app:info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron
  }));
  ipcMain.handle('app:open-log', () => {
    shell.showItemInFolder(logFile());
    return true;
  });
  ipcMain.handle('app:about', () => {
    showAbout();
    return true;
  });
  ipcMain.handle('updates:check', () => checkForUpdates());
  ipcMain.handle('updates:install', () => {
    if (!app.isPackaged) return false;
    log('info', 'User chose restart and install');
    setImmediate(() => autoUpdater.quitAndInstall());
    return true;
  });
  ipcMain.handle('shell:open-external', (_event, url) => openExternal(url));
}

function start() {
  app.setName(APP_NAME);
  app.setAppUserModelId('com.lekh.myapp.test');

  // The custom header replaces the menu bar, so remove the default one.
  Menu.setApplicationMenu(null);

  app.on('second-instance', () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });

  autoUpdater.logger = {
    info: m => log('info', m),
    warn: m => log('warn', m),
    error: m => log('error', m),
    debug: () => {}
  };
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  registerUpdateEvents();
  registerIpc();

  app.whenReady().then(() => {
    log('info', `Started ${app.getName()} ${app.getVersion()} (packaged: ${app.isPackaged})`);
    createWindow();
    if (app.isPackaged) {
      setTimeout(() => checkForUpdates(), 4000);
    }
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
