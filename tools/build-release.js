// Builds everything a release needs into dist/release. Usage: node tools/build-release.js [win32|linux]
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist'), out = path.join(dist, 'release'), platform = process.argv[2] || 'win32', pkg = require('../package.json'), engine = require('electron/package.json').version;
(async () => {
  const { packager } = await import('@electron/packager'); fs.rmSync(dist, { recursive: true, force: true });
  const [dir] = await packager({ dir: root, name: 'Tanglaw', platform, arch: 'x64', out: dist, asar: false, quiet: true, ...(platform === 'win32' ? { extraResource: path.join(root, 'bin/ffmpeg.exe'), icon: path.join(root, 'app/icons/tanglaw.ico') } : {}), ignore: [/^\/(dist|bin|src|docs|screens|tools|test|\.git|\.github)($|\/)/, /^\/(\.gitignore|\.gitattributes|package-lock\.json|CHANGELOG\.md)$/] });
  const app = path.join(dir, 'resources/app'), final = path.join(dist, 'Tanglaw'), mods = path.join(app, 'node_modules');
  for (const n of fs.readdirSync(mods)) if (n !== 'sql.js') fs.rmSync(path.join(mods, n), { recursive: true, force: true });
  const sql = path.join(mods, 'sql.js/dist'); for (const n of fs.readdirSync(sql)) if (!/^sql-wasm\.(js|wasm)$/.test(n)) fs.rmSync(path.join(sql, n), { recursive: true, force: true }); // the library ships many builds, we use one
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, main: pkg.main, engine }, null, 1));
  fs.writeFileSync(path.join(dir, 'README.txt'), fs.readFileSync(path.join(root, 'README.md'), 'utf8').replace(/<picture>[\s\S]*?<\/picture>\s*/, '')); if (platform === 'win32') fs.writeFileSync(path.join(dir, 'Tanglaw safe mode.bat'), '@echo off\r\nstart "" "%~dp0Tanglaw.exe" --safe\r\n'), fs.copyFileSync(path.join(root, 'tools/Tanglaw check.bat'), path.join(dir, 'Tanglaw check.bat'));
  fs.renameSync(dir, final); fs.mkdirSync(out); const tar = (name, from) => { execFileSync('tar', ['--format=ustar', '-czf', name, '-C', path.relative(out, from).replace(/\\/g, '/'), '.'], { cwd: out, stdio: 'inherit' }); const f = path.join(out, name); return { name, size: fs.statSync(f).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex') }; };
  const log = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), m = new RegExp(`^## ${pkg.version.replace(/\./g, '\\.')}\\b.*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm').exec(log); if (!m) throw new Error('Write what is new in CHANGELOG.md first.'); const notes = m[1].trim();
  const info = { version: pkg.version, engine, notes, app: tar('tanglaw-app.tar.gz', path.join(final, 'resources/app')), full: tar('tanglaw-full.tar.gz', final) };
  fs.writeFileSync(path.join(out, 'update.json'), JSON.stringify(info, null, 1)); fs.writeFileSync(path.join(dist, 'notes.md'), notes + '\n');
  if (platform === 'win32') process.platform === 'win32' ? execFileSync('tar', ['-a', '-cf', 'release/Tanglaw-Windows.zip', 'Tanglaw'], { cwd: dist, stdio: 'inherit' }) : execFileSync('zip', ['-qr9', 'release/Tanglaw-Windows.zip', 'Tanglaw'], { cwd: dist, stdio: 'inherit' });
  for (const f of fs.readdirSync(out)) console.log(f, (fs.statSync(path.join(out, f)).size / 1e6).toFixed(1) + ' MB');
})().catch(e => { console.error(e); process.exit(1); });
