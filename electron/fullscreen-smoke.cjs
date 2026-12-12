const { app } = require('electron');
const path = require('node:path');
const assert = require('node:assert/strict');
process.env.PONDS_TEST_DATA_DIR = path.resolve('.desktop-test-data');
app.setPath('userData', path.resolve('.desktop-test-data/fullscreen-profile'));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
(async () => {
  const { mainWindow } = await require('./main.cjs');
  await delay(500);
  assert.equal(mainWindow.isFullScreen(), true);
  assert.equal(mainWindow.isMenuBarVisible(), false);
  mainWindow.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
  mainWindow.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
  await delay(700);
  assert.equal(mainWindow.isFullScreen(), false);
  console.log('PASS: launches full screen with hidden menu; Escape exits full screen');
  app.exit(0);
})().catch(error => { console.error(error); app.exit(1); });
