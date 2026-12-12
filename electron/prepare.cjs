const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const root = path.resolve(__dirname, '..');
  const target = process.argv[2] || path.join(root, 'desktop-app');
  const config = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
  await fs.mkdir(path.join(target, 'electron'), { recursive: true });
  await fs.cp(path.join(root, 'desktop-dist'), path.join(target, 'desktop-dist'), { recursive: true });
  for (const name of ['main.cjs', 'storage.cjs', 'preload.cjs', 'printing.cjs', 'phone-print.cjs']) await fs.copyFile(path.join(__dirname, name), path.join(target, 'electron', name));
  await fs.writeFile(path.join(target, 'package.json'), JSON.stringify({ name: config.name, version: config.version, description: config.description, author: config.author, main: 'electron/main.cjs' }, null, 2));
})().catch(error => { console.error(error); process.exit(1); });
