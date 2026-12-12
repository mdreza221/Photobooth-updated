const { app, dialog, Menu } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
process.env.PONDS_TEST_DATA_DIR = path.resolve('.desktop-test-data');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.setPath('userData', path.resolve('.desktop-test-data/profile'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const printing = require('./printing.cjs');
let phonePrint;
printing.printPhoneSheet = async (_parent, bytes, deviceName) => { phonePrint = { bytes, deviceName }; };
const phonePrinting = require('./phone-print.cjs');
const createReceiver = phonePrinting.createReceiver;
let phonePort;
phonePrinting.createReceiver = print => {
  const receiver = createReceiver(print, { host: '127.0.0.1', port: 0 });
  const start = receiver.start;
  receiver.start = async () => { phonePort = await start(); return phonePort; };
  return receiver;
};
const boot = require('./main.cjs');
const deadline = setTimeout(() => { console.error('Smoke test timeout'); app.exit(1); }, 90000);
(async () => {
  const { mainWindow, store, root } = await boot;
  mainWindow.webContents.debugger.attach();
  await mainWindow.webContents.debugger.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: 720, height: 1280, deviceScaleFactor: 1, mobile: false,
  });
  mainWindow.webContents.on('console-message', event => { if (event.level === 'error') console.error('Renderer:', event.message); });
  const js = async code => {
    try { return await mainWindow.webContents.executeJavaScript(code, true); }
    catch (error) { throw new Error(`${code}: ${error.message}`); }
  };
  const waitFor = async code => {
    for (let i = 0; i < 150; i++) { if (await js(code)) return; await delay(200); }
    throw new Error('Timed out waiting for ' + code);
  };
  const previousCount = store.data.sessions.length;
  const persist = store.persist.bind(store);
  let failSave = true;
  store.persist = async () => { if (failSave) throw new Error('Simulated disk full'); return persist(); };
  await waitFor('!!document.querySelector("details summary")');
  const setMotionPreference = value => mainWindow.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value }],
  });
  await setMotionPreference('no-preference');
  await js('window.__boothBackdrop = document.querySelector(".booth-backdrop"); true');
  const backdropTransform = 'getComputedStyle(window.__boothBackdrop, "::before").transform';
  const initialTransform = await js(backdropTransform);
  await waitFor(`${backdropTransform} !== ${JSON.stringify(initialTransform)}`);
  await setMotionPreference('reduce');
  assert.equal(await js('getComputedStyle(window.__boothBackdrop, "::before").animationName'), 'none');
  assert.equal(await js('getComputedStyle(window.__boothBackdrop, "::after").animationName'), 'none');
  await setMotionPreference('no-preference');
  assert.equal(await js('document.querySelector(".strip-display").getBoundingClientRect().top > document.querySelector("h1").getBoundingClientRect().bottom'), true);
  await waitFor('Array.from(document.images).every(image => image.complete && image.naturalWidth > 0)');
  assert.equal(await js('!!document.querySelector("input[type=file]")'), false);
  assert.equal(await js('Array.from(document.querySelectorAll("*")).some(node => getComputedStyle(node).backgroundImage.includes("skitto-purple.png"))'), true);
  await js('document.querySelector("details summary").click(); document.querySelector("input[value=auto]").click(); Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("START NOW")).click()');
  await waitFor('!!document.querySelector("video")');
  assert.equal(await js('document.querySelector(".booth-backdrop") === window.__boothBackdrop'), true);
  const preview = await js(`(() => {
    const { width, height, left } = document.querySelector('video').getBoundingClientRect();
    return { viewportWidth: innerWidth, viewportHeight: innerHeight, width, height, left };
  })()`);
  assert.deepEqual([preview.viewportWidth, preview.viewportHeight], [720, 1280]);
  assert.ok(preview.width >= 400 && preview.width <= 480 && preview.height < 480);
  assert.ok(Math.abs(preview.left + preview.width / 2 - preview.viewportWidth / 2) < 2);
  assert.equal(await js('getComputedStyle(document.querySelector("video")).transform'), 'none');
  await js(`window.__captureTransforms = []; const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) { if (source instanceof HTMLVideoElement) window.__captureTransforms.push(this.getTransform().a); return originalDrawImage.call(this, source, ...args); }; true;`);
  await waitFor('document.body.textContent.includes("PHOTO STRIP READY!")');
  assert.equal(await js('document.body.textContent.includes("One yellow strip and one purple strip on a 6.3 × 4.3-inch sheet.")'), true);
  await waitFor('!!document.querySelector("[role=alert]")');
  assert.equal(store.data.sessions.length, previousCount);
  failSave = false;
  await js('document.querySelector("[role=alert] button").click()');
  await waitFor('!document.querySelector("[role=alert]")');
  for (let i = 0; i < 30 && store.data.sessions.length === previousCount; i++) await delay(200);
  assert.equal(store.data.sessions.length, previousCount + 1);
  assert.equal(await js('!!document.querySelector("[role=alert]")'), false);
  const record = store.data.sessions[0];
  assert.equal((await fs.stat(path.join(root, record.strip_path))).size > 1000, true);
  assert.deepEqual((await fs.readdir(path.join(root, record.photos_folder))).sort(), ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg']);
  assert.deepEqual(await js('window.__captureTransforms'), [1, 1, 1]);
  assert.deepEqual(await js(`(() => { const image = document.querySelector('img[alt="Your photo strip"]'); return [image.naturalWidth, image.naturalHeight]; })()`), [1280, 1875]);
  const savedImage = require('electron').nativeImage.createFromBuffer(await fs.readFile(path.join(root, record.strip_path)));
  assert.deepEqual(savedImage.getSize(), { width: 1280, height: 1875 });
  const bitmap = savedImage.toBitmap();
  for (let y = 65; y < 1790; y += 17) {
    const left = (y * 1280 + 633) * 4;
    const right = (y * 1280 + 665) * 4;
    assert.ok(bitmap[left + 1] > 160 && bitmap[left] < 130, 'Yellow artwork must reach the center');
    assert.ok(bitmap[right] > bitmap[right + 1] && bitmap[right + 1] < 110, 'Purple artwork must sit inside the supplied yellow border');
  }
  const cutEdge = (90 * 1280 + 640) * 4;
  assert.ok(bitmap[cutEdge + 2] > 200 && bitmap[cutEdge + 1] > 170, 'The center cut must pass through the yellow border');
  for (const [x, y] of [[320, 293], [320, 790], [320, 1288], [941, 373], [941, 847], [941, 1321]]) {
    const offset = (y * 1280 + x) * 4;
    assert.ok(Math.min(...bitmap.subarray(offset, offset + 3)) < 240, 'All six openings must contain a photo');
  }
  await fs.writeFile(path.join(root, 'fixed-4r-preview.jpg'), await fs.readFile(path.join(root, record.strip_path)));
  const templatePixel = await js(`(async () => {
    const image = document.querySelector('img[alt="Your photo strip"]'); await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 1800;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(5, 5, 1, 1).data).slice(0,3);
  })()`);
  assert.ok(templatePixel[0] > 220 && templatePixel[1] > 180 && templatePixel[2] < 125, 'Yellow frame must be used in the exported strip');
  assert.equal(await js('document.body.textContent.includes("Scan to Download")'), false);
  let printOptions;
  let printContents;
  const printJob = new Promise((resolve, reject) => {
    app.once('browser-window-created', (_event, window) => {
      window.webContents.print = (options, callback) => {
        printOptions = options;
        (async () => {
          printContents = await window.webContents.executeJavaScript(`(() => {
            const image = document.images[0].getBoundingClientRect();
            const page = document.body.getBoundingClientRect();
            return {
              images: document.images.length, text: document.body.innerText,
              centered: Math.abs(image.left + image.width / 2 - page.width / 2) < 1 &&
                Math.abs(image.top + image.height / 2 - page.height / 2) < 1,
              fitsPage: Math.abs(image.width - page.width) < 0.1 && Math.abs(image.height - page.height) < 0.1,
            };
          })()`);
          const pdf = await window.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true });
          await fs.writeFile(path.join(root, 'native-strip-print.pdf'), pdf);
          callback(true);
          resolve();
        })().catch(error => { callback(false, error.message); reject(error); });
      };
    });
  });
  await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("Print Photo")).click()');
  await printJob;
  assert.equal(printOptions.silent, false);
  assert.equal(printOptions.landscape, true);
  assert.deepEqual(printOptions.pageSize, { width: 109220, height: 160020 });
  const originalDialog = dialog.showMessageBox;
  const originalErrorBox = dialog.showErrorBox;
  const originalPrinters = mainWindow.webContents.getPrintersAsync;
  let phoneCode;
  let phoneError;
  dialog.showMessageBox = async (_window, options) => {
    phoneCode = options.detail?.match(/Pairing code: (\S+)/)?.[1];
    return { response: 0 };
  };
  dialog.showErrorBox = (_title, message) => { phoneError = message; };
  mainWindow.webContents.getPrintersAsync = async () => [{ name: 'Test 4R Printer', isDefault: true }];
  const phoneMenu = Menu.getApplicationMenu().items[0].submenu.items.find(item => item.label === 'Phone printing…');
  try {
    phoneMenu.click();
    for (let i = 0; i < 30 && !phoneCode && !phoneError; i++) await delay(100);
  } finally {
    dialog.showMessageBox = originalDialog;
    dialog.showErrorBox = originalErrorBox;
    mainWindow.webContents.getPrintersAsync = originalPrinters;
  }
  assert.ok(phoneCode, phoneError || 'PC must display a pairing code');
  assert.match(phoneCode, /^\d{6}$/);
  const discovery = require('node:dgram').createSocket('udp4');
  try {
    const reply = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('PC discovery timed out')), 2000);
      discovery.once('message', message => { clearTimeout(timeout); resolve(message.toString()); });
      discovery.send('SKITTO_PRINT_DISCOVER_V1', phonePort, '127.0.0.1');
    });
    assert.equal(reply, 'SKITTO_PRINT_READY_V1');
  } finally { discovery.close(); }
  const pair = code => fetch(`http://127.0.0.1:${phonePort}/pair`, {
    method: 'POST', headers: { 'X-Skitto-Code': code },
  });
  assert.equal((await pair('wrong-code')).status, 403);
  const paired = await pair(phoneCode);
  assert.equal(paired.status, 200);
  const phoneToken = await paired.text();
  assert.match(phoneToken, /^[A-Za-z0-9_-]{22}$/);
  const phoneSheet = await fs.readFile(path.join(root, record.strip_path));
  const requestPrint = code => fetch(`http://127.0.0.1:${phonePort}/print`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg', 'X-Skitto-Code': code },
    body: phoneSheet,
  });
  assert.equal((await requestPrint('wrong-code')).status, 403);
  const phoneResponse = await requestPrint(phoneToken);
  assert.equal(phoneResponse.status, 200, await phoneResponse.text());
  assert.deepEqual(phonePrint, { bytes: phoneSheet, deviceName: 'Test 4R Printer' });
  assert.deepEqual(printContents, { images: 1, text: '', centered: true, fitsPage: true });
  await fs.writeFile(path.join(root, 'browser-strip-print.pdf'), await mainWindow.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }));
  assert.equal(await js('Array.from(document.querySelectorAll("button")).some(button => button.textContent.includes("DOWNLOAD"))'), false);
  await mainWindow.loadURL('ponds://app/');
  await waitFor('!!document.querySelector("details summary")');
  await js('document.querySelector("details summary").click(); document.querySelector("input[value=manual]").click(); Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("START NOW")).click()');
  for (let photo = 1; photo <= 3; photo++) {
    const preview = `document.querySelector('img[alt="Preview of photo ${photo}"]')`;
    await waitFor(`document.body.textContent.includes("PHOTO ${photo} OF 3")`);
    for (const action of ['Retake', 'Use photo']) {
      await waitFor('!!document.querySelector("button[aria-label^=Take]:enabled")');
      await js('document.querySelector("button[aria-label^=Take]").click()');
      await waitFor(`!!(${preview})`);
      assert.equal(await js(`document.body.textContent.includes("PHOTO ${photo} OF 3")`), true);
      assert.equal(store.data.sessions.length, previousCount + 1);
      await js(`Array.from(document.querySelectorAll("button")).find(button => button.textContent.trim() === "${action}").click()`);
    }
  }
  await waitFor('document.body.textContent.includes("PHOTO STRIP READY!")');
  assert.equal(store.data.sessions.length, previousCount + 2);
  assert.equal((await fs.readdir(path.join(root, store.data.sessions[0].photos_folder))).length, 3);
  await mainWindow.loadURL('ponds://app/admin');
  await waitFor('!!document.querySelector("input[type=password]")');
  const apiCheck = await js(`(async () => {
    const response = await fetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@photobooth.app', password: 'admin123' }) });
    const login = await response.json();
    const rows = await fetch('/api/sessions', { headers: { Authorization: 'Bearer ' + login.access_token } }).then(r => r.json());
    return Array.isArray(rows) && rows.length > 0;
  })()`);
  assert.equal(apiCheck, true);
  console.log('PASS: manual retake on all three photos, automatic capture, automatic local save, save retry, unmirrored capture, two-copy 4R printing');
  clearTimeout(deadline); app.exit(0);
})().catch(error => { console.error(error); clearTimeout(deadline); app.exit(1); });
