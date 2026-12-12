const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { LocalStore } = require('./storage.cjs');
const jpeg = 'data:image/jpeg;base64,/9j/2Q==';

async function setup(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ponds-storage-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const store = new LocalStore(root); await store.init();
  return { root, store };
}
test('automatically saves originals, strip and metadata, and reloads them after restart', async t => {
  const { root, store } = await setup(t);
  const record = await store.createSession({ photos: [jpeg, jpeg, jpeg], strip: jpeg });
  const files = await fs.readdir(path.join(root, record.folder));
  assert.deepEqual(files, ['session.json']);
  assert.deepEqual((await fs.readdir(path.join(root, record.photos_folder))).sort(), ['photo-1.jpg', 'photo-2.jpg', 'photo-3.jpg']);
  assert.equal(record.strip_path.startsWith('Photo Strips'), true);
  assert.equal(record.photos_folder.startsWith('Original Photos'), true);
  assert.equal((await store.download(record.public_id)).toString('base64'), '/9j/2Q==');
  const reopened = new LocalStore(root); await reopened.init();
  assert.equal(reopened.data.sessions[0].public_id, record.public_id);
  await reopened.handle('DELETE', '/api/sessions/1', {});
  assert.equal(reopened.data.sessions.length, 0);
  assert.equal((await fs.stat(path.join(root, record.strip_path))).isFile(), true);
});
test('saves the single original for a 4R portrait', async t => {
  const { root, store } = await setup(t);
  const record = await store.createSession({ photos: [jpeg], strip: jpeg });
  assert.deepEqual(await fs.readdir(path.join(root, record.photos_folder)), ['photo-1.jpg']);
  assert.equal((await store.download(record.public_id)).toString('base64'), '/9j/2Q==');
});
test('downloads from older versions still resolve without moving existing photos', async t => {
  const { root, store } = await setup(t);
  const folder = path.join('Sessions', 'legacy-session');
  await fs.mkdir(path.join(root, folder), { recursive: true });
  await fs.writeFile(path.join(root, folder, 'photo-strip.jpg'), Buffer.from('/9j/2Q==', 'base64'));
  store.data.sessions.push({ public_id: 'legacy-session', folder });
  await store.persist();
  const reopened = new LocalStore(root); await reopened.init();
  assert.equal((await reopened.download('legacy-session')).toString('base64'), '/9j/2Q==');
});
test('concurrent sessions receive unique IDs and persist without dropping records', async t => {
  const { root, store } = await setup(t);
  const rows = await Promise.all(Array.from({ length: 5 }, () => store.createSession({ photos: [jpeg, jpeg, jpeg], strip: jpeg })));
  assert.equal(new Set(rows.map(row => row.id)).size, 5);
  const reopened = new LocalStore(root); await reopened.init();
  assert.equal(reopened.data.sessions.length, 5);
});
test('invalid images and incomplete sessions are rejected before recording data', async t => {
  const { store } = await setup(t);
  await assert.rejects(store.createSession({ photos: [jpeg, jpeg], strip: jpeg }));
  await assert.rejects(store.createSession({ photos: ['data:image/jpeg;base64,YQ==', jpeg, jpeg], strip: jpeg }));
  assert.equal(store.data.sessions.length, 0);
});
test('templates and settings work without the remote database', async t => {
  const { root, store } = await setup(t);
  await store.handle('POST', '/api/templates', { name: 'First', status: 'active', config: { title: 'One' } });
  await store.handle('POST', '/api/templates', { name: 'Second', status: 'active', config: { title: 'Two' } });
  await store.handle('PUT', '/api/settings', { values: { captureMode: 'auto' } });
  const reopened = new LocalStore(root); await reopened.init();
  assert.equal(reopened.data.templates.filter(row => row.status === 'active').length, 1);
  assert.equal(reopened.data.settings.captureMode, 'auto');
});
test('unreadable existing index is reported rather than replaced with an empty gallery', async t => {
  const { root } = await setup(t);
  await fs.writeFile(path.join(root, 'index.json'), 'invalid json');
  await assert.rejects(new LocalStore(root).init());
});
test('failed index writes are surfaced and retries do not duplicate gallery entries', async t => {
  const { store } = await setup(t);
  const persist = store.persist.bind(store);
  store.persist = async () => { throw new Error('Disk full'); };
  await assert.rejects(store.createSession({ photos: [jpeg, jpeg, jpeg], strip: jpeg }), /Disk full/);
  assert.equal(store.data.sessions.length, 0);
  store.persist = persist;
  await store.createSession({ photos: [jpeg, jpeg, jpeg], strip: jpeg });
  assert.equal(store.data.sessions.length, 1);
});
