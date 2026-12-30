'use strict';
// Starts the newest installed version. Updates never overwrite files: each one gets its own folder,
// and if a new version does not start, the previous one opens again.
const fs = require('fs'), path = require('path');
const arg = process.argv.find(a => a.startsWith('--home=')), exeDir = path.dirname(process.execPath);
const home = arg ? arg.slice(7) : exeDir;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const own = require('./package.json').version;
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const dir = process.env.TANGLAW_VERSIONS || path.join(home, 'versions'), file = path.join(dir, 'state.json');
const T = global.tanglaw = { home, dir, own, newer, rolledBack: null, state: read(file) || {},
  save() { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(T.state)); fs.renameSync(file + '.tmp', file); } };
let main = __dirname, s = T.state;
try {
  if (!arg && s.trying && s.trying === s.current) { // it was started once and never finished opening
    T.rolledBack = s.current; s.bad = s.current; s.current = s.previous || null; s.previous = null; delete s.trying; T.save();
  }
  if (s.current && newer(s.current, own)) {
    const v = path.join(dir, s.current), p = read(path.join(v, 'package.json'));
    if (p && fs.existsSync(path.join(v, 'main.js'))) {
      const engine = p.engine && p.engine !== process.versions.electron && path.join(dir, 'engine-' + p.engine, process.platform === 'win32' ? 'Tanglaw.exe' : 'Tanglaw');
      if (!s.confirmed || s.confirmed !== s.current) { s.trying = s.current; T.save(); }
      if (engine && fs.existsSync(engine) && !arg) { // this version brings a newer engine, so hand over to it
        require('child_process').spawn(engine, ['--home=' + home, ...process.argv.slice(1).filter(a => a.startsWith('--'))], { detached: true, stdio: 'ignore' }).unref();
        main = null; require('electron').app.exit(0);
      } else main = v;
    }
  }
} catch (e) { T.error = e; main = __dirname; }
if (main) {
  T.version = require(path.join(main, 'package.json')).version;
  try { require(path.join(main, 'main.js')); } catch (e) {
    if (main === __dirname) throw e; // nothing older to go back to
    const { app } = require('electron'); try { fs.appendFileSync(path.join(app.getPath('userData'), 'log.txt'), `${new Date().toISOString()} version ${T.version} failed: ${e.stack}\n`); } catch { /* go back anyway */ }
    app.releaseSingleInstanceLock(); app.relaunch(); app.exit(0); // the next start sees the unfinished version and goes back
  }
}
