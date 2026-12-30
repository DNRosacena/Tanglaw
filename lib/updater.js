'use strict';
// Looks for a newer version on GitHub, downloads it, checks it, and puts it beside the current one.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto'), { Transform, Readable } = require('stream'), { pipeline } = require('stream/promises');
const REPO = 'DNRosacena/Tanglaw', BASE = `https://github.com/${REPO}/releases/`;
// Unpacks a tar stream. Refuses anything that would land outside the target folder.
function untar(target) {
  let buf = Buffer.alloc(0), left = 0, pad = 0, out = null; const root = path.resolve(target);
  const str = (b, a, n) => b.toString('utf8', a, a + n).replace(/\0.*$/s, '');
  return new Transform({
    transform(chunk, _e, cb) {
      try {
        buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
        for (;;) {
          if (left > 0) { if (!buf.length) break; const n = Math.min(left, buf.length); fs.writeSync(out, buf, 0, n); buf = buf.subarray(n); left -= n; if (left) break; fs.closeSync(out); out = null; }
          if (pad) { if (buf.length < pad) break; buf = buf.subarray(pad); pad = 0; }
          if (buf.length < 512) break; const h = buf.subarray(0, 512); buf = buf.subarray(512); if (h.every(x => !x)) continue;
          const name = [str(h, 345, 155), str(h, 0, 100)].filter(Boolean).join('/'), size = parseInt(str(h, 124, 12).trim() || '0', 8), type = String.fromCharCode(h[156] || 48), to = path.resolve(root, name);
          if (to !== root && !to.startsWith(root + path.sep)) throw new Error('The update has a file with an unsafe name.');
          if (type === '5') fs.mkdirSync(to, { recursive: true }); else if (type === '0') { fs.mkdirSync(path.dirname(to), { recursive: true }); out = fs.openSync(to, 'w', parseInt(str(h, 100, 8), 8) & 0o755 || 0o644); left = size; pad = (512 - size % 512) % 512; if (!size) { fs.closeSync(out); out = null; } } else throw new Error('The update has an unexpected kind of file.');
        }
        cb();
      } catch (e) { cb(e); }
    },
    flush(cb) { cb(left || out ? new Error('The update is incomplete.') : null); }
  });
}
class Updater {
  constructor({ T, fetch, notify, log, base }) { Object.assign(this, { T, fetch, notify, log, base: base || BASE, info: null, busy: false }); }
  async check() {
    const r = await this.fetch(this.base + 'latest/download/update.json', { cache: 'no-store' }); if (r.status === 404) return { none: true }; if (!r.ok) throw new Error('GitHub answered ' + r.status + '.');
    const u = await r.json(); if (!/^\d+\.\d+\.\d+$/.test(u.version) || !/^\d+\.\d+\.\d+$/.test(u.engine)) throw new Error('The update information is damaged.');
    if (!this.T.newer(u.version, this.T.version)) return { none: true };
    const parts = [u.app]; if (u.engine !== process.versions.electron) { if (!u.full) throw new Error('This update needs a part that is missing.'); parts.push(u.full); }
    for (const p of parts) if (!p || !/^[\w.-]+\.tar\.gz$/.test(p.name) || !/^[0-9a-f]{64}$/.test(p.sha256) || !(p.size > 0)) throw new Error('The update information is damaged.');
    this.info = { version: u.version, engine: u.engine, notes: String(u.notes || '').slice(0, 2000), parts, size: parts.reduce((a, p) => a + p.size, 0), failedBefore: this.T.state.bad === u.version }; return { version: u.version, notes: this.info.notes, size: this.info.size, failedBefore: this.info.failedBefore };
  }
  async install() {
    if (this.busy) return; if (!this.info) throw new Error('There is no update to install.'); this.busy = true; const { T, info } = this, work = path.join(T.dir, 'download');
    try {
      fs.rmSync(work, { recursive: true, force: true }); try { fs.mkdirSync(work, { recursive: true }); } catch { throw new Error('Tanglaw cannot write in its own folder: ' + T.dir); }
      const st = fs.statfsSync(work), free = st.bavail * st.bsize, need = info.size * 4 + 50e6; if (free < need) throw new Error(`The drive needs ${Math.ceil(need / 1e6)} MB free. It has ${Math.floor(free / 1e6)} MB.`);
      let done = 0;
      for (const p of info.parts) {
        const f = path.join(work, p.name), hash = crypto.createHash('sha256'), r = await this.fetch(`${this.base}download/v${info.version}/${p.name}`); if (!r.ok) throw new Error('The download failed. GitHub answered ' + r.status + '.');
        let got = 0; await pipeline(Readable.fromWeb(r.body), new Transform({ transform: (c, _e, cb) => { got += c.length; if (got > p.size) return cb(new Error('The download is larger than expected.')); hash.update(c); done += c.length; this.notify({ state: 'download', part: done / info.size }); cb(null, c); } }), fs.createWriteStream(f));
        if (got !== p.size || hash.digest('hex') !== p.sha256) throw new Error('The download was damaged. Try again.');
        this.notify({ state: 'unpack' }); const full = p !== info.parts[0], name = full ? 'engine-' + info.engine : info.version, tmp = path.join(work, name), to = path.join(T.dir, name);
        await pipeline(fs.createReadStream(f), zlib.createGunzip(), untar(tmp)); fs.rmSync(f); if (!full) { const v = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'), 'utf8')); if (v.version !== info.version || !fs.existsSync(path.join(tmp, 'main.js'))) throw new Error('The update does not contain the right version.'); }
        fs.rmSync(to, { recursive: true, force: true }); fs.renameSync(tmp, to);
      }
      const s = T.state, was = s.current && T.newer(s.current, T.own) ? s.current : null; s.previous = was; s.current = info.version; delete s.trying; if (s.bad === info.version) delete s.bad; T.save(); this.log('update installed', info.version); this.notify({ state: 'ready', version: info.version });
    } finally { this.busy = false; fs.rmSync(work, { recursive: true, force: true }); }
  }
  // Called once the window is open and working.
  confirm() {
    const s = this.T.state; if (s.current !== this.T.version) return; if (s.confirmed !== s.current || s.trying) { s.confirmed = s.current; delete s.trying; this.T.save(); }
    const keep = new Set([s.current, s.previous].filter(Boolean)); let e = null; try { e = require(path.join(this.T.dir, s.current, 'package.json')).engine; } catch { /* keep all engines */ }
    try { for (const n of fs.readdirSync(this.T.dir)) if ((/^\d+\.\d+\.\d+$/.test(n) && !keep.has(n)) || (e && n.startsWith('engine-') && n !== 'engine-' + e && n !== 'engine-' + process.versions.electron)) fs.rmSync(path.join(this.T.dir, n), { recursive: true, force: true }); } catch (x) { this.log('cleanup', x); }
  }
}
module.exports = { Updater, untar, REPO };
