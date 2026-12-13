const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const { version } = require('../package.json');
  const executable = path.resolve(process.argv[2] || `release/We-For-Us-${version}-Windows.exe`);
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(executable, ['--remote-debugging-port=19433', `--user-data-dir=${path.resolve('.desktop-test-data/packaged-profile')}`], { env, windowsHide: true, stdio: 'ignore' });
  child.on('error', error => { console.error(error); process.exit(1); });
  let socket;
  try {
    let target;
    for (let i = 0; i < 150; i++) {
      const targets = await fetch('http://127.0.0.1:19433/json/list').then(r => r.json()).catch(() => []);
      target = targets.find(row => row.type === 'page' && row.url.startsWith('ponds://app'));
      if (target) break;
      await delay(300);
    }
    assert.ok(target, 'Portable EXE must launch its bundled app');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    let id = 0;
    const pending = new Map();
    socket.onmessage = event => { const message = JSON.parse(event.data); const handler = pending.get(message.id); if (handler) { pending.delete(message.id); message.error ? handler.reject(message.error) : handler.resolve(message.result); } };
    const command = (method, params = {}) => new Promise((resolve, reject) => { const requestId = ++id; pending.set(requestId, { resolve, reject }); socket.send(JSON.stringify({ id: requestId, method, params })); });
    let ready = false;
    for (let i = 0; i < 100; i++) {
      const result = await command('Runtime.evaluate', { expression: 'document.body.textContent.includes("START NOW") && Array.from(document.images).every(image => image.complete && image.naturalWidth > 0)', returnByValue: true });
      ready = result.result?.value;
      if (ready) break;
      await delay(200);
    }
    assert.ok(ready, 'Packaged UI and local logos/template/sample photos must load');
    const bridge = await command('Runtime.evaluate', { expression: 'typeof window.pondsDesktop?.printStrip === "function" && typeof window.pondsDesktop?.showPhonePrint === "function"', returnByValue: true });
    assert.equal(bridge.result?.value, true, 'Packaged native print bridge must be available');
    const fullscreen = await command('Runtime.evaluate', { expression: 'innerWidth === screen.width && innerHeight === screen.height', returnByValue: true });
    assert.equal(fullscreen.result?.value, true, 'App must launch with a full-screen viewport');
    const screenshot = await command('Page.captureScreenshot');
    await fs.mkdir('.desktop-test-data', { recursive: true });
    await fs.writeFile('.desktop-test-data/packaged-preview.png', Buffer.from(screenshot.data, 'base64'));
    console.log('PASS: packaged app launches full screen with bundled assets and native print bridge');
    await command('Browser.close').catch(() => {});
  } finally { socket?.close(); child.kill(); }
})().catch(error => { console.error(error); process.exit(1); });
