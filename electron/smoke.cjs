const { app } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
process.env.PONDS_TEST_DATA_DIR = path.resolve('.desktop-test-data');
app.commandLine.appendSwitch('use-fake-device-for-media-stream');
app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
app.setPath('userData', path.resolve('.desktop-test-data/profile'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const boot = require('./main.cjs');
const deadline = setTimeout(() => { console.error('Smoke test timeout'); app.exit(1); }, 90000);
(async () => {
  const { mainWindow, store, root } = await boot;
  mainWindow.webContents.on('console-message', event => { if (event.level === 'error') console.error('Renderer:', event.message); });
  const js = async code => {
    try { return await mainWindow.webContents.executeJavaScript(code, true); }
    catch (error) { throw new Error(`${code}: ${error.message}`); }
  };
  const waitFor = async code => {
    for (let i = 0; i < 150; i++) { if (await js(code)) return; await delay(200); }
    throw new Error('Timed out waiting for ' + code);
  };
  await js('localStorage.removeItem("photobooth_mirror_photos")');
  await mainWindow.loadURL('ponds://app/');
  const previousCount = store.data.sessions.length;
  const persist = store.persist.bind(store);
  let failSave = true;
  store.persist = async () => { if (failSave) throw new Error('Simulated disk full'); return persist(); };
  await waitFor('!!document.querySelector("details summary")');
  assert.equal(await js('Array.from(document.images).every(image => image.complete && image.naturalWidth > 0)'), true);
  await js(`(async () => {
    document.querySelector('details summary').click();
    const image = new Image(); image.src = '/templates/ponds-strip.png'; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 1800;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0, 600, 1800);
    context.fillStyle = 'rgb(241,204,88)'; context.fillRect(0, 0, 30, 30);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const transfer = new DataTransfer(); transfer.items.add(new File([blob], 'test-upload-template.png', { type: 'image/png' }));
    const input = document.querySelector('input[type=file]'); input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await waitFor('document.body.textContent.includes("Preview: test-upload-template.png")');
  await js(`(() => {
    const input = document.querySelector('input[aria-label="Photo 1 x percent"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '12'); input.dispatchEvent(new Event('input', { bubbles: true }));
    Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Save template').click();
  })()`);
  await waitFor('document.body.textContent.includes("Template saved on this device.")');
  await mainWindow.loadURL('ponds://app/');
  await waitFor('document.body.textContent.includes("test-upload-template.png")');
  await js('document.querySelector("details summary").click(); document.querySelector("input[value=auto]").click(); Array.from(document.querySelectorAll("button")).find(button => button.textContent === "Start with custom template").click()');
  await waitFor('!!document.querySelector("video")');
  assert.equal(await js('getComputedStyle(document.querySelector("video")).transform'), 'none');
  await js(`window.__captureTransforms = []; const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) { if (source instanceof HTMLVideoElement) window.__captureTransforms.push(this.getTransform().a); return originalDrawImage.call(this, source, ...args); }; true;`);
  await waitFor('document.body.textContent.includes("PHOTO STRIP READY!")');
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
  const templatePixel = await js(`(async () => {
    const image = document.querySelector('img[alt="Your photo strip"]'); await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 1800;
    const context = canvas.getContext('2d'); context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(5, 5, 1, 1).data).slice(0,3);
  })()`);
  assert.ok(templatePixel[0] > 225 && templatePixel[1] > 190 && templatePixel[2] < 110, 'Uploaded artwork must be used in the exported strip');
  assert.equal(await js('document.body.textContent.includes("Scan to Download")'), false);
  let printOptions;
  let printContents;
  const printJob = new Promise((resolve, reject) => {
    app.once('browser-window-created', (_event, window) => {
      window.webContents.print = (options, callback) => {
        printOptions = options;
        (async () => {
          printContents = await window.webContents.executeJavaScript('({ images: document.images.length, text: document.body.innerText, width: document.images[0].width, height: document.images[0].height, transform: getComputedStyle(document.images[0]).transform })');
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
  assert.deepEqual(printOptions.pageSize, { width: 101600, height: 152400 });
  assert.deepEqual(printContents, { images: 2, text: '', width: 192, height: 576, transform: 'none' });
  await fs.writeFile(path.join(root, 'browser-strip-print.pdf'), await mainWindow.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true }));
  await mainWindow.loadURL('ponds://app/');
  await waitFor('!!document.querySelector("details summary")');
  await waitFor('document.body.textContent.includes("test-upload-template.png")');
  await js('document.querySelector("details summary").click(); Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("Reset to default template")).click()');
  await waitFor('document.body.textContent.includes("We For Us frames")');
  await mainWindow.loadURL('ponds://app/');
  await waitFor('document.body.textContent.includes("We For Us frames")');
  assert.equal(await js('document.querySelector("input[value=auto]").checked'), true);
  await waitFor('Array.from(document.querySelectorAll("button")).some(button => button.textContent.includes("START NOW"))');
  await js('document.querySelector("details summary").click(); document.querySelector("input[type=checkbox]").click()');
  await mainWindow.loadURL('ponds://app/');
  await waitFor('document.querySelector("input[type=checkbox]")?.checked');
  await waitFor('Array.from(document.querySelectorAll("button")).some(button => !button.disabled && button.textContent.includes("START NOW"))');
  await js('document.querySelector("details summary").click(); document.querySelector("input[value=manual]").click(); Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("START NOW")).click()');
  await waitFor('document.body.textContent.includes("CHOOSE YOUR FRAME")');
  assert.deepEqual(await js('Array.from(document.querySelectorAll("main button")).map(button => button.textContent.trim())'), ['← Back', '2R · Three-photo strip', '4R · Single portrait']);
  assert.equal(await js('!!document.querySelector("video")'), false);
  await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent === "← Back").click()');
  await waitFor('!!document.querySelector("details summary")');
  await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("START NOW")).click()');
  await waitFor('document.body.textContent.includes("CHOOSE YOUR FRAME")');
  await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent.startsWith("2R")).click()');
  await waitFor('!!document.querySelector("video") && document.querySelector("video").readyState >= 2');
  assert.equal(await js('getComputedStyle(document.querySelector("video")).transform'), 'matrix(-1, 0, 0, 1, 0, 0)');
  await js(`window.__captureTransforms = []; const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage; CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) { if (source instanceof HTMLVideoElement) window.__captureTransforms.push([this.getTransform().a, this.getTransform().e, source.videoWidth]); return originalDrawImage.call(this, source, ...args); }; true;`);
  await delay(4000);
  assert.equal(await js('document.body.textContent.includes("PHOTO 1 OF 3")'), true);
  for (let photo = 1; photo <= 3; photo++) {
    await waitFor(`document.body.textContent.includes("PHOTO ${photo} OF 3")`);
    await waitFor('!!document.querySelector("button[aria-label^=Take]:enabled")');
    await js('document.querySelector("button[aria-label^=Take]").click()');
    await waitFor(`!!document.querySelector('img[alt="Preview of photo ${photo}"]')`);
    await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent.trim() === "Use photo").click()');
  }
  await waitFor('document.body.textContent.includes("PHOTO STRIP READY!")');
  const transforms = await js('window.__captureTransforms');
  assert.equal(transforms.length, 3);
  assert.ok(transforms.every(([scaleX, translationX, videoWidth]) => scaleX === -1 && translationX === videoWidth));
  const result = await js(`(async () => {
    const image = document.querySelector('img[alt="Your two 2R photo strips"]');
    await image.decode();
    return [image.naturalWidth, image.naturalHeight, document.querySelectorAll('#photo-strip-print img').length];
  })()`);
  assert.deepEqual(result, [1200, 1890, 1], 'Both strips must print together on a 4 x 6.3-inch sheet');
  const stripPrint = new Promise((resolve, reject) => {
    app.once('browser-window-created', (_event, window) => {
      window.webContents.print = (options, callback) => {
        window.webContents.executeJavaScript('({ images: document.images.length, height: getComputedStyle(document.images[0]).height })')
          .then(layout => {
            callback(true);
            resolve({ options, layout });
          }, error => {
            callback(false, error.message);
            reject(error);
          });
      };
    });
  });
  await js('Array.from(document.querySelectorAll("button")).find(button => button.textContent.includes("Print Photo")).click()');
  const { options, layout } = await stripPrint;
  assert.deepEqual(options.pageSize, { width: 101600, height: 160020 });
  assert.equal(layout.images, 1);
  assert.ok(Math.abs(parseFloat(layout.height) - 6.3 * 96) < 0.1);

  await mainWindow.loadURL('ponds://app/admin');
  await waitFor('!!document.querySelector("input[type=password]")');
  const apiCheck = await js(`(async () => {
    const response = await fetch('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@photobooth.app', password: 'admin123' }) });
    const login = await response.json();
    const rows = await fetch('/api/sessions', { headers: { Authorization: 'Bearer ' + login.access_token } }).then(r => r.json());
    return Array.isArray(rows) && rows.length > 0;
  })()`);
  assert.equal(apiCheck, true);
  console.log('PASS: frame picker, two-strip sheet export, upload/save/reload/custom export/reset template, capture modes, mirrored and unmirrored photos, save retry, two-copy 4R print, local admin API');
  clearTimeout(deadline); app.exit(0);
})().catch(error => { console.error(error); clearTimeout(deadline); app.exit(1); });
