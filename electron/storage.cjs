const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

class LocalStore {
  constructor(root) { this.root = root; this.queue = Promise.resolve(); }
  async init() {
    await fs.mkdir(this.root, { recursive: true });
    try { this.data = JSON.parse(await fs.readFile(path.join(this.root, 'index.json'), 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      this.data = { sessions: [], templates: [], settings: {}, nextSession: 1, nextTemplate: 1 };
      await this.persist();
    }
  }
  async persist() {
    const file = path.join(this.root, 'index.json');
    await fs.writeFile(file + '.tmp', JSON.stringify(this.data, null, 2));
    await fs.rename(file + '.tmp', file);
  }
  mutate(action) {
    const operation = this.queue.then(action);
    this.queue = operation.catch(() => {});
    return operation;
  }
  decodeImage(value) {
    const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(value || '');
    if (!match) throw new Error('Invalid JPEG image');
    const buffer = Buffer.from(match[1], 'base64');
    if (buffer.length < 4 || buffer[0] !== 255 || buffer[1] !== 216) throw new Error('Invalid JPEG data');
    return buffer;
  }
  async createSession(body) {
    if (!Array.isArray(body.photos) || ![1, 3].includes(body.photos.length)) throw new Error('One or three photos are required');
    const photos = body.photos.map(value => this.decodeImage(value));
    const strip = this.decodeImage(body.strip);
    return this.mutate(async () => {
      const publicId = randomUUID();
      const time = new Date().toISOString();
      const folder = path.join('Sessions', time.slice(0, 10), `${time.slice(11, 19).replaceAll(':', '-')}-${publicId}`);
      const directory = path.join(this.root, folder);
      const sessionName = path.basename(folder);
      const photosFolder = path.join('Original Photos', time.slice(0, 10), sessionName);
      const stripPath = path.join('Photo Strips', time.slice(0, 10), `${sessionName}.jpg`);
      await Promise.all([directory, path.join(this.root, photosFolder), path.dirname(path.join(this.root, stripPath))].map(dir => fs.mkdir(dir, { recursive: true })));
      for (let i = 0; i < photos.length; i++) await fs.writeFile(path.join(this.root, photosFolder, `photo-${i + 1}.jpg`), photos[i], { flag: 'wx' });
      await fs.writeFile(path.join(this.root, stripPath), strip, { flag: 'wx' });
      const record = { id: `S-${String(this.data.nextSession).padStart(4, '0')}`, public_id: publicId, name: body.name || 'Guest', phone: body.phone || '', time, status: 'generated', folder, photos_folder: photosFolder, strip_path: stripPath, download_url: `/api/download/${publicId}` };
      await fs.writeFile(path.join(directory, 'session.json'), JSON.stringify(record, null, 2));
      this.data.sessions.unshift(record);
      this.data.nextSession++;
      try { await this.persist(); }
      catch (error) {
        this.data.sessions.shift();
        this.data.nextSession--;
        throw error;
      }
      return record;
    });
  }
  async download(publicId) {
    const record = this.data.sessions.find(row => row.public_id === publicId);
    if (!record) return null;
    return fs.readFile(path.join(this.root, record.strip_path || path.join(record.folder, 'photo-strip.jpg')));
  }
  async handle(method, pathname, body) {
    if (method === 'POST' && pathname === '/api/sessions') return this.createSession(body);
    if (method === 'GET' && pathname === '/api/sessions') return this.data.sessions;
    if (method === 'GET' && pathname === '/api/templates') return this.data.templates;
    if (method === 'GET' && pathname === '/api/settings') return this.data.settings;
    return this.mutate(async () => {
      if (method === 'PUT' && pathname === '/api/settings') {
        Object.assign(this.data.settings, body.values);
      } else if (['POST', 'PUT'].includes(method) && /^\/api\/templates(?:\/\d+)?$/.test(pathname)) {
        const id = method === 'POST' ? this.data.nextTemplate++ : Number(pathname.split('/').pop());
        const existing = this.data.templates.findIndex(row => row.id === id);
        if (method === 'PUT' && existing < 0) throw new Error('Template not found');
        if (body.status === 'active') this.data.templates.forEach(row => { if (row.status === 'active') row.status = 'draft'; });
        const row = { ...body.config, id, name: body.name, status: body.status, updated: new Date().toLocaleDateString('en-US') };
        if (existing < 0) this.data.templates.push(row); else this.data.templates[existing] = row;
        await this.persist();
        return { id };
      } else if (method === 'DELETE' && /^\/api\/templates\/\d+$/.test(pathname)) {
        this.data.templates = this.data.templates.filter(row => row.id !== Number(pathname.split('/').pop()));
      } else if (method === 'DELETE' && /^\/api\/sessions\/\d+$/.test(pathname)) {
        // Hide from the gallery while preserving the captured files on disk.
        const id = Number(pathname.split('/').pop());
        this.data.sessions = this.data.sessions.filter(row => Number(row.id.slice(2)) !== id);
      } else throw new Error('Unsupported local operation');
      await this.persist();
      return { saved: Object.keys(body?.values || {}).length };
    });
  }
}
module.exports = { LocalStore };
