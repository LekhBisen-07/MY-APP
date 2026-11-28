const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

let win;

function createWindow() {
  win = new BrowserWindow({
    width: 900,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile('index.html');
}

function sendStatus(status, data) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('update-status', { status, data });
  }
}

autoUpdater.autoDownload = true;
autoUpdater.on('checking-for-update', () => sendStatus('checking'));
autoUpdater.on('update-available', info => sendStatus('available', info.version));
autoUpdater.on('update-not-available', () => sendStatus('none'));
autoUpdater.on('download-progress', p => sendStatus('progress', Math.round(p.percent)));
autoUpdater.on('update-downloaded', info => sendStatus('downloaded', info.version));
autoUpdater.on('error', err => sendStatus('error', err.message));

ipcMain.handle('get-version', () => app.getVersion());
ipcMain.handle('check-for-updates', async () => {
  if (!app.isPackaged) return 'dev-mode';
  await autoUpdater.checkForUpdates();
  return 'ok';
});
ipcMain.handle('install-update', () => autoUpdater.quitAndInstall());

app.whenReady().then(() => {
  createWindow();
  if (app.isPackaged) {
    autoUpdater.checkForUpdatesAndNotify();
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
