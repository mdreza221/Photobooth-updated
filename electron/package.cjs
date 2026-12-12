const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
(async () => {
  const root = path.resolve(__dirname, '..');
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'skitto-package-'));
  try {
    const source = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
    const fixed = process.env.VITE_FIXED_BUILD === 'true';
    const filename = fixed ? `Skitto-Photo-Booth-${source.version}-Fixed-4R-Windows.exe` : `Skitto-Photo-Booth-${source.version}-Windows.exe`;
    const output = path.join(root, 'release', `v${source.version}${fixed ? '-fixed-4r' : ''}`);
    const config = { ...source.build, win: { ...source.build.win, artifactName: filename, icon: path.join(root, source.build.win.icon) }, electronVersion: source.devDependencies.electron, directories: { app: '.', output } };
    const configFile = path.join(stage, 'builder.json');
    await fs.writeFile(configFile, JSON.stringify(config));
    for (const args of [
      [path.join(__dirname, 'prepare.cjs'), stage],
      [require.resolve('electron-builder/cli.js'), '--projectDir', stage, '--config', configFile, '--win', 'portable', '--x64'],
    ]) {
      const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', windowsHide: true, env: { ...process.env, ELECTRON_BUILDER_COMPRESSION_LEVEL: '5' } });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error('Packaging command failed');
    }
    await fs.copyFile(path.join(output, filename), path.join(root, 'release', filename));
  } finally { await fs.rm(stage, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exit(1); });
