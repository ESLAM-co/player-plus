const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const MEDIA_EXTS = new Set([
  '.mp4', '.mkv', '.webm', '.mov', '.avi', '.m4v', '.ogv', '.ogg',
  '.ts', '.m2ts', '.mpg', '.mpeg', '.wmv', '.flv', '.3gp',
  '.mp3', '.aac', '.flac', '.wav', '.m4a', '.opus'
]);
const SUB_EXTS = new Set(['.srt', '.vtt', '.ass', '.ssa']);
const PLAYLIST_EXTS = new Set(['.m3u', '.m3u8']);

let mainWindow = null;
let pendingOpenFiles = [];

function extractCliFiles(argv) {
  const files = [];
  for (const arg of argv.slice(app.isPackaged ? 1 : 2)) {
    if (!arg || arg.startsWith('-')) continue;
    try {
      if (fs.existsSync(arg) && fs.statSync(arg).isFile()) {
        files.push(path.resolve(arg));
      }
    } catch (_) { /* ignore invalid paths */ }
  }
  return files;
}

function filePathToUrl(filePath) {
  const normalized = filePath.replace(/\\/g, '/');
  return normalized.startsWith('/')
    ? `file://${encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F')}`
    : `file:///${encodeURI(normalized).replace(/#/g, '%23').replace(/\?/g, '%3F')}`;
}

function describeLocalFile(filePath) {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  return {
    name: path.basename(filePath),
    path: filePath,
    url: filePathToUrl(filePath),
    dir: path.dirname(filePath),
    folderName: path.basename(path.dirname(filePath)),
    ext,
    size: stat.size,
    mtime: stat.mtimeMs,
    isMedia: MEDIA_EXTS.has(ext),
    isSubtitle: SUB_EXTS.has(ext),
    isPlaylist: PLAYLIST_EXTS.has(ext)
  };
}

function scanDirectoryRecursive(dirPath, maxFiles = 2000) {
  const results = [];
  const stack = [dirPath];
  while (stack.length > 0 && results.length < maxFiles) {
    const current = stack.pop();
    let entries = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (MEDIA_EXTS.has(ext) || SUB_EXTS.has(ext)) {
          try {
            results.push(describeLocalFile(fullPath));
          } catch (_) { /* ignore unreadable */ }
        }
      }
      if (results.length >= maxFiles) break;
    }
  }
  return results;
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 820,
    minWidth: 900,
    minHeight: 580,
    backgroundColor: '#090A0D',
    frame: false,
    titleBarStyle: 'hidden',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'app', 'index.html'));

  mainWindow.on('maximize', () => mainWindow?.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('window:maximized', false));
  mainWindow.on('enter-full-screen', () => mainWindow?.webContents.send('window:fullscreen', true));
  mainWindow.on('leave-full-screen', () => mainWindow?.webContents.send('window:fullscreen', false));

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingOpenFiles.length > 0) {
      const files = pendingOpenFiles.map(fp => {
        try { return describeLocalFile(fp); } catch (_) { return null; }
      }).filter(Boolean);
      pendingOpenFiles = [];
      if (files.length > 0) {
        mainWindow.webContents.send('app:open-files', files);
      }
    }
  });
}

// Single-instance lock so double-clicking a video opens it in the running Player Plus window
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const files = extractCliFiles(argv).map(fp => {
      try { return describeLocalFile(fp); } catch (_) { return null; }
    }).filter(Boolean);
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
      if (files.length > 0) {
        mainWindow.webContents.send('app:open-files', files);
      }
    }
  });

  app.whenReady().then(() => {
    pendingOpenFiles = extractCliFiles(process.argv);
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Secure IPC handlers
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
  return mainWindow.isMaximized();
});
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});
ipcMain.handle('window:set-always-on-top', (_e, flag) => {
  if (!mainWindow) return false;
  mainWindow.setAlwaysOnTop(Boolean(flag), 'floating');
  return Boolean(flag);
});

ipcMain.handle('dialog:open-media', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Media Files', extensions: [...MEDIA_EXTS].map(e => e.slice(1)) },
      { name: 'Playlists', extensions: ['m3u', 'm3u8'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  if (res.canceled) return [];
  return res.filePaths.map(describeLocalFile);
});

ipcMain.handle('dialog:open-folder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory']
  });
  if (res.canceled || !res.filePaths.length) return [];
  return scanDirectoryRecursive(res.filePaths[0]);
});

ipcMain.handle('dialog:open-subtitle', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [
      { name: 'Subtitles', extensions: ['srt', 'vtt', 'ass', 'ssa'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const fp = res.filePaths[0];
  const buf = fs.readFileSync(fp);
  return {
    name: path.basename(fp),
    path: fp,
    bytes: Array.from(buf)
  };
});

ipcMain.handle('fs:read-file-bytes', async (_e, filePath) => {
  if (typeof filePath !== 'string' || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  if (!SUB_EXTS.has(ext) && !PLAYLIST_EXTS.has(ext)) return null;
  const buf = fs.readFileSync(filePath);
  return { name: path.basename(filePath), path: filePath, bytes: Array.from(buf) };
});

ipcMain.handle('fs:find-companion-subs', async (_e, mediaPath) => {
  if (typeof mediaPath !== 'string' || !fs.existsSync(mediaPath)) return [];
  const dir = path.dirname(mediaPath);
  const base = path.basename(mediaPath, path.extname(mediaPath)).toLowerCase();
  const subs = [];
  try {
    for (const entry of fs.readdirSync(dir)) {
      const ext = path.extname(entry).toLowerCase();
      if (!SUB_EXTS.has(ext)) continue;
      if (entry.toLowerCase().startsWith(base)) {
        const full = path.join(dir, entry);
        subs.push({ name: entry, path: full, bytes: Array.from(fs.readFileSync(full)) });
      }
    }
  } catch (_) { /* ignore */ }
  return subs;
});

ipcMain.handle('app:get-info', () => ({
  name: 'Player Plus',
  version: app.getVersion(),
  platform: process.platform,
  electron: process.versions.electron
}));
