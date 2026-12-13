const { app, BrowserWindow, protocol, net, session, Menu, shell, dialog, ipcMain, nativeImage, clipboard } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { LocalStore } = require('./storage.cjs');
const { printStrip, printPhoneSheet, isPhoneSheet } = require('./printing.cjs');
const { createReceiver, localAddresses } = require('./phone-print.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'ponds', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const APP_NAME = "We For Us";
app.setName(APP_NAME);
const tokens = new Set();
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
let mainWindow;

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { mainWindow?.restore(); mainWindow?.focus(); });
  module.exports = app.whenReady().then(async () => {
    const root = !app.isPackaged && process.env.PONDS_TEST_DATA_DIR || path.join(app.getPath('documents'), APP_NAME);
    const store = new LocalStore(root);
    await store.init();
    const fs = require('node:fs/promises');
    await Promise.all(['Photo Strips', 'Original Photos'].map(name => fs.mkdir(path.join(root, name), { recursive: true })));
    const bundle = path.join(__dirname, '..', 'desktop-dist');
    protocol.handle('ponds', async request => {
      try {
        const url = new URL(request.url);
        if (url.host !== 'app') return new Response('Not found', { status: 404 });
        if (url.pathname.startsWith('/api/')) {
          const body = ['POST', 'PUT'].includes(request.method) ? await request.json() : {};
          if (url.pathname === '/api/auth/login' && request.method === 'POST') {
            if (body.email !== 'admin@photobooth.app' || body.password !== 'admin123') return json({ detail: 'Invalid email or password' }, 401);
            const token = randomUUID(); tokens.add(token);
            return json({ access_token: token, token_type: 'bearer' });
          }
          if (request.method === 'GET' && url.pathname.startsWith('/api/download/')) {
            const image = await store.download(url.pathname.split('/').pop());
            return image ? new Response(image, { headers: { 'Content-Type': 'image/jpeg', 'Content-Disposition': 'attachment; filename="photo-strip.jpg"' } }) : json({ detail: 'Not found' }, 404);
          }
          const publicRequest = (request.method === 'POST' && url.pathname === '/api/sessions') || (request.method === 'GET' && ['/api/settings', '/api/templates'].includes(url.pathname));
          if (!publicRequest && !tokens.has((request.headers.get('Authorization') || '').replace(/^Bearer /, ''))) return json({ detail: 'Sign in required' }, 401);
          return json(await store.handle(request.method, url.pathname, body));
        }
        const pathname = ['/', '/admin'].includes(url.pathname) ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
        const file = path.resolve(bundle, pathname);
        const relative = path.relative(bundle, file);
        if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return new Response('Forbidden', { status: 403 });
        return net.fetch(pathToFileURL(file).toString());
      } catch (error) { return json({ detail: error.message }, 500); }
    });
    session.defaultSession.setPermissionRequestHandler((contents, permission, callback, details) => {
      callback(contents === mainWindow?.webContents && contents.getURL().startsWith('ponds://app/') && permission === 'media' && !(details.mediaTypes || []).includes('audio'));
    });
    session.defaultSession.setPermissionCheckHandler((contents, permission, origin) => contents === mainWindow?.webContents && origin.startsWith('ponds://app') && permission === 'media');
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => callback({ cancel: /^https?:/.test(details.url) }));
    mainWindow = new BrowserWindow({ fullscreen: true, autoHideMenuBar: true, width: 1280, height: 900, minWidth: 700, minHeight: 650, backgroundColor: '#131d48', icon: path.join(bundle, 'branding', 'we-for-us-app-icon.png'), title: APP_NAME, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
    let printing = false;
    let phoneReceiver;
    let configuringPhonePrint = false;
    app.once('before-quit', () => phoneReceiver?.server.close());
    const showPhonePrint = async () => {
      if (configuringPhonePrint) return;
      configuringPhonePrint = true;
      try {
        if (!phoneReceiver) {
          if (!localAddresses().length) throw new Error('Connect the PC to the same Wi-Fi or hotspot as the phone first.');
          const printers = await mainWindow.webContents.getPrintersAsync();
          if (!printers.length) throw new Error('Install or connect a Windows printer first.');
          const { response } = await dialog.showMessageBox(mainWindow, {
            title: 'Phone printing', message: 'Select the printer for phone jobs.',
            buttons: [...printers.map(printer => printer.displayName || printer.name), 'Cancel'],
            defaultId: Math.max(0, printers.findIndex(printer => printer.isDefault)), cancelId: printers.length,
          });
          if (response === printers.length) return;
          const deviceName = printers[response].name;
          const receiver = createReceiver(async bytes => {
            if (printing) throw new Error('The PC is busy printing another sheet.');
            if (!isPhoneSheet(nativeImage.createFromBuffer(bytes).getSize())) throw new Error('Invalid photo sheet dimensions.');
            printing = true;
            try {
              await printPhoneSheet(mainWindow, bytes, deviceName);
            } finally { printing = false; }
          });
          receiver.port = await receiver.start();
          phoneReceiver = receiver;
        }
        const addresses = localAddresses().map(ip => `${ip}:${phoneReceiver.port}`);
        const { response } = await dialog.showMessageBox(mainWindow, {
          title: 'Phone printing', message: 'This PC is ready. Tap Print Photo on your phone.',
          detail: `Pairing code: ${phoneReceiver.code}\nManual connection: ${addresses.join(' or ')}`,
          buttons: ['Done', 'Copy pairing code', 'Stop receiver'], defaultId: 0, cancelId: 0,
        });
        if (response === 1) clipboard.writeText(phoneReceiver.code);
        if (response === 2) {
          phoneReceiver.server.close();
          phoneReceiver = null;
        }
      } catch (error) {
        dialog.showErrorBox('Phone printing', error.message);
      } finally { configuringPhonePrint = false; }
    };
    ipcMain.handle('ponds:phone-print', async event => {
      if (event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || event.senderFrame.url !== 'ponds://app/') throw new Error('Invalid phone printing request');
      await showPhonePrint();
    });
    ipcMain.handle('ponds:print-strip', async (event, image) => {
      if (event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || !event.senderFrame.url.startsWith('ponds://app/')) throw new Error('Invalid print request');
      if (printing) throw new Error('A print dialog is already open');
      printing = true;
      try { return await printStrip(mainWindow, image); }
      finally { printing = false; }
    });
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type === 'keyDown' && input.key === 'Escape' && mainWindow.isFullScreen()) {
        event.preventDefault();
        mainWindow.setFullScreen(false);
      }
    });
    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('ponds://app/')) event.preventDefault(); });
    session.defaultSession.on('will-download', (_event, item) => {
      item.setSaveDialogOptions({ defaultPath: path.join(root, item.getFilename()) });
    });
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { label: APP_NAME, submenu: [
        { label: 'Home', click: () => mainWindow.loadURL('ponds://app/') },
        { label: 'Phone printing…', click: showPhonePrint },
        { label: 'Open saved photos folder', click: () => shell.openPath(root) },
        { label: 'Open photo strips', click: () => shell.openPath(path.join(root, 'Photo Strips')) },
        { label: 'Open original photos', click: () => shell.openPath(path.join(root, 'Original Photos')) },
        { label: 'Admin', click: () => mainWindow.loadURL('ponds://app/admin') },
        { type: 'separator' }, { role: 'quit' },
      ] },
      { label: 'View', submenu: [{ role: 'togglefullscreen' }, { role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }] },
    ]));
    await mainWindow.loadURL('ponds://app/');
    return { mainWindow, store, root };
  }).catch(error => { dialog.showErrorBox('Unable to start Photo Booth', error.message); app.quit(); });
}
app.on('window-all-closed', () => app.quit());
