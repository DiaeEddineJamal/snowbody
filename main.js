// Snowbody as a Windows app: a window around the web build, with a menu added (see prepare.js).
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

const ORIGIN = 'app://snowbody';
const ROOT = path.join(__dirname, 'game'); // made by prepare.js
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};
// The camera (never the microphone), keeping the screen on, and copying text.
const ALLOWED = new Set(['media', 'screen-wake-lock', 'clipboard-sanitized-write']);

// Laptops with two graphics cards: use the fast one.
app.commandLine.appendSwitch('force_high_performance_gpu');

// A real origin, so that fetch, workers, the camera and saved settings all work offline.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

let win = null;

async function serve(request) {
  const url = new URL(request.url);
  const name = decodeURIComponent(url.pathname).slice(1) || 'index.html';
  // Every game file sits in one flat folder.
  if (url.host !== 'snowbody' || !/^[\w.-]+$/.test(name) || !TYPES[path.extname(name)]) {
    return new Response('Not found', { status: 404 });
  }
  try {
    const body = await fs.readFile(path.join(ROOT, name));
    return new Response(body, { headers: { 'content-type': TYPES[path.extname(name)] } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}

function openWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 640,
    minHeight: 400,
    show: false,
    title: 'Snowbody',
    backgroundColor: '#a9bfd0',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.once('ready-to-show', () => {
    win.maximize();
    win.show();
  });
  for (const change of ['enter-full-screen', 'leave-full-screen']) {
    win.on(change, () => win.webContents.send('full-screen', win.isFullScreen()));
  }
  win.on('closed', () => { win = null; });

  const page = win.webContents;
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', (event) => {
    if (!event.url.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  page.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11' || (input.alt && input.key === 'Enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });
  page.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit' || !win) return;
    const choice = dialog.showMessageBoxSync(win, {
      type: 'error',
      title: 'Snowbody',
      message: 'Snowbody stopped unexpectedly.',
      detail: 'If this keeps happening, close other programs and update your graphics driver.',
      buttons: ['Restart', 'Quit'],
      cancelId: 1,
    });
    if (choice === 0) page.reload();
    else app.quit();
  });
  win.loadURL(`${ORIGIN}/index.html`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', serve);
    session.defaultSession.setPermissionRequestHandler((_page, permission, reply, details) => {
      reply(ALLOWED.has(permission) && !details.mediaTypes?.includes('audio'));
    });
    session.defaultSession.setPermissionCheckHandler((_page, permission, _origin, details) =>
      ALLOWED.has(permission) && details.mediaType !== 'audio');
    ipcMain.on('quit', () => app.quit());
    ipcMain.on('full-screen', (_event, on) => win?.setFullScreen(on));
    openWindow();
  });
}
