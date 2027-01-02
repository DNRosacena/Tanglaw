'use strict';
// The Choir window: everything that needs files, other programs or other processes.
const fs = require('fs'), fsp = fs.promises, path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const clean = s => String(s || '').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, 90) || 'Song', ID = /^[\w-]{8,60}$/;
class ChoirStudio {
  constructor({ electron, lib, root, ffmpeg, icon, log, dark, lock, added }) { Object.assign(this, { e: electron, dir: path.join(lib, 'choir'), root, ffmpeg, icon, log, dark, lock, added }); this.win = null; this.file = null; this.jobs = new Map(); this.n = 0; fs.mkdirSync(path.join(this.dir, 'pictures'), { recursive: true }); this.listen(); }
  open(file) {
    if (this.win && !this.win.isDestroyed()) { if (this.win.isMinimized()) this.win.restore(); this.win.show(); this.win.focus(); return; }
    const w = this.win = new this.e.BrowserWindow({ width: 1320, height: 860, minWidth: 1020, minHeight: 640, show: false, backgroundColor: this.dark() ? '#15171a' : '#bfc4cb', title: 'Choir', icon: this.icon, autoHideMenuBar: true, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false } });
    this.lock(w); w.removeMenu(); w.loadURL('app://tanglaw/choir.html'); w.once('ready-to-show', () => w.show()); void file;
    w.webContents.on('console-message', e => { if (e.level === 'error') this.log('choir page', e.message, e.sourceId + ':' + e.lineNumber); });
    w.webContents.on('context-menu', (e, p) => { if (p.isEditable) this.e.Menu.buildFromTemplate([{ role: 'undo' }, { type: 'separator' }, { role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { type: 'separator' }, { role: 'selectAll' }]).popup({ window: w }); });
    w.on('close', e => { if (this.making && !this.sure) { e.preventDefault(); this.e.dialog.showMessageBox(w, { type: 'warning', buttons: ['Keep going', 'Stop and close'], defaultId: 0, cancelId: 0, message: 'The video is not finished', detail: 'Closing now stops making it.' }).then(r => { if (r.response === 1) { this.sure = true; w.close(); } }); } });
    w.on('closed', () => { this.win = null; this.sure = false; this.cancelVideo(); this.proc?.kill(); });
  }
  send(v) { if (this.win && !this.win.isDestroyed()) this.win.webContents.send('choir', v); }
  worker() {
    if (this.proc) return this.proc; const p = this.proc = this.e.utilityProcess.fork(path.join(__dirname, 'worker.js'), [], { serviceName: 'Tanglaw choir', stdio: 'ignore', execArgv: ['--max-old-space-size=6000'] });
    p.on('message', m => { const j = this.jobs.get(m.id); if (!j) return; if (m.progress) return this.send({ progress: m.progress }); this.jobs.delete(m.id); if (m.error) { if (m.error !== 'stopped') this.log('choir', m.stack || m.error); j.no(new Error(m.error)); } else j.ok(m.done); });
    p.on('exit', code => { if (this.proc === p) this.proc = null; for (const j of this.jobs.values()) j.no(new Error(code ? 'Reading stopped unexpectedly. The video may be too long for this computer’s memory.' : 'stopped')); this.jobs.clear(); }); return p;
  }
  ask(m) { const id = ++this.n; return new Promise((ok, no) => { this.jobs.set(id, { ok, no }); this.worker().postMessage({ ...m, id, ffmpeg: this.ffmpeg }); }); }
  serve(p) { // files that only this window may see
    if (p === '/choir/source') return this.file; const m = /^\/choir\/picture\/([\w-]+\.\w+)$/.exec(p); return m ? path.join(this.dir, 'pictures', m[1]) : null;
  }
  listen() {
    const { dialog, app, shell } = this.e, on = (ch, fn) => this.e.ipcMain.handle('choir-' + ch, (e, ...a) => { if (!this.win || e.sender !== this.win.webContents) throw new Error('Not allowed'); return fn(...a); }), at = id => { if (!ID.test(id)) throw new Error('Unknown song'); return path.join(this.dir, id + '.json'); };
    const use = async file => { const i = await this.ask({ do: 'probe', file }); this.file = file; return { file, name: path.basename(file, path.extname(file)), info: i }; };
    on('start', () => ({ backgrounds: fs.readdirSync(path.join(this.root, 'app/bg')).filter(f => f.endsWith('.jpg')).map(f => f.slice(0, -4)) }));
    on('pick', async dropped => { let f = dropped; if (!f) { const r = await dialog.showOpenDialog(this.win, { title: 'Choose the accompaniment video', defaultPath: app.getPath('videos'), properties: ['openFile'], filters: [{ name: 'Videos and audio', extensions: ['mp4', 'm4v', 'mov', 'webm', 'mkv', 'mp3', 'wav', 'm4a', 'ogg'] }] }); if (r.canceled) return null; f = r.filePaths[0]; } if (!/\.(mp4|m4v|mov|webm|mkv|mp3|wav|m4a|ogg)$/i.test(f) || !fs.existsSync(f)) throw new Error('Choose a video or an audio file.'); return use(f); });
    on('read', async () => { if (!this.file) throw new Error('Open a video first.'); return this.ask({ do: 'read', file: this.file, data: path.join(this.root, 'data') }); });
    on('stop', () => { this.proc?.postMessage({ do: 'stop' }); });
    on('list', async () => { const o = []; for (const f of await fsp.readdir(this.dir)) if (f.endsWith('.json')) try { const s = JSON.parse(await fsp.readFile(path.join(this.dir, f), 'utf8')); o.push({ id: s.id, title: s.title || s.name, changed: s.changed }); } catch { /* skip a damaged file */ } return o.sort((a, b) => b.changed - a.changed); });
    on('load', async id => { const s = JSON.parse(await fsp.readFile(at(id), 'utf8')); this.file = fs.existsSync(s.file) ? s.file : null; return { ...s, missing: !this.file }; });
    on('save', async s => { const f = at(s.id); await fsp.writeFile(f + '.tmp', JSON.stringify(s)); await fsp.rename(f + '.tmp', f); });
    on('remove', id => fsp.rm(at(id), { force: true }));
    on('picture', async () => { const r = await dialog.showOpenDialog(this.win, { title: 'Choose a background picture', properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp'] }] }); if (r.canceled) return null; const n = crypto.randomUUID() + path.extname(r.filePaths[0]).toLowerCase(); await fsp.copyFile(r.filePaths[0], path.join(this.dir, 'pictures', n)); return '/choir/picture/' + n; });
    on('video-start', async o => {
      if (this.making) throw new Error('A video is already being made.'); if (!this.file) throw new Error('The accompaniment video was moved or deleted. Open it again.');
      const w = Math.round(+o.w), h = Math.round(+o.h), fps = Math.round(+o.fps), dur = +o.duration; if (!(w > 0 && w <= 3840 && h > 0 && h <= 2160 && fps > 0 && fps <= 60 && dur > 0 && dur < 7200)) throw new Error('The video size is not right.');
      const r = process.env.TANGLAW_CHOIR_OUT ? { filePath: process.env.TANGLAW_CHOIR_OUT } : await dialog.showSaveDialog(this.win, { title: 'Save the lyrics video', defaultPath: path.join(app.getPath('videos'), clean(o.title) + ' lyrics video.mp4'), filters: [{ name: 'MP4 video', extensions: ['mp4'] }] }); if (r.canceled || !r.filePath) return null;
      if (path.resolve(r.filePath) === path.resolve(this.file)) throw new Error('Choose another name, so the accompaniment video is kept.');
      const tmp = r.filePath.replace(/\.mp4$/i, '') + '.part.mp4', p = spawn(this.ffmpeg, ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', o.format === 'BGRA' ? 'bgra' : 'rgba', '-s', `${w}x${h}`, '-r', String(fps), '-i', 'pipe:0', '-i', this.file, '-map', '0:v', '-map', '1:a:0?', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:a', 'aac', '-b:a', '192k', '-t', dur.toFixed(3), '-movflags', '+faststart', '-metadata', 'title=' + clean(o.title), tmp], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
      const j = this.making = { p, tmp, file: r.filePath, err: '', size: w * h * 4, end: new Promise(ok => p.on('close', ok)) }; p.stderr.on('data', d => { j.err = (j.err + d).slice(-2000); }); p.on('error', e => { j.err = e.message; }); p.stdin.on('error', () => {}); return true; });
    on('video-frame', async buf => { const j = this.making; if (!j) throw new Error('stopped'); const b = Buffer.from(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength); if (b.length !== j.size) throw new Error('A picture had the wrong size.'); if (j.p.exitCode !== null) throw new Error('The video could not be written. ' + j.err.split('\n')[0]); if (!j.p.stdin.write(b)) await new Promise((ok, no) => { const d = () => { c(); ok(); }, x = () => { c(); no(new Error('The video could not be written. ' + j.err.split('\n')[0])); }, c = () => { j.p.stdin.off('drain', d); j.p.off('close', x); }; j.p.stdin.once('drain', d); j.p.once('close', x); }); });
    on('video-end', async (ok, toMedia) => { const j = this.making; if (!j) return null; if (!ok) { this.cancelVideo(); return null; } j.p.stdin.end(); const code = await j.end; this.making = null; if (code) { fs.rmSync(j.tmp, { force: true }); this.log('choir video', j.err); throw new Error('The video could not be finished. ' + j.err.split('\n')[0]); } await fsp.rename(j.tmp, j.file); if (toMedia) await this.added(j.file); return j.file; });
    on('show', f => { if (f && fs.existsSync(f)) shell.showItemInFolder(f); });
    on('score', (song, options) => this.ask({ do: 'score', song, options }));
    on('score-pdf', async (title, pages) => { const r = process.env.TANGLAW_CHOIR_PDF ? { filePath: process.env.TANGLAW_CHOIR_PDF } : await dialog.showSaveDialog(this.win, { title: 'Save the score', defaultPath: path.join(app.getPath('documents'), clean(title) + ' score.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] }); if (r.canceled) return null; await fsp.writeFile(r.filePath, await this.pdf(pages)); return r.filePath; });
    on('score-file', async (title, xml) => { const r = await dialog.showSaveDialog(this.win, { title: 'Save for MuseScore', defaultPath: path.join(app.getPath('documents'), clean(title) + '.musicxml'), filters: [{ name: 'MusicXML', extensions: ['musicxml'] }] }); if (r.canceled) return null; await fsp.writeFile(r.filePath, String(xml)); return r.filePath; });
  }
  async pdf(pages) { // the pages are drawings without any script; they are printed in a hidden window
    const f = path.join(this.dir, 'print.html'), html = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:"><style>@page{size:A4;margin:0}*{margin:0}svg{display:block;width:210mm;height:297mm;page-break-after:always;break-after:page}svg:last-child{break-after:auto;page-break-after:auto}</style>${pages.map(s => String(s)).join('')}`;
    await fsp.writeFile(f, html); const w = new this.e.BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, javascript: false } }); try { await w.loadFile(f); return await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } }); } finally { w.destroy(); fs.rmSync(f, { force: true }); }
  }
  cancelVideo() { const j = this.making; if (!j) return; this.making = null; try { j.p.kill(); } catch { /* already gone */ } j.end.then(() => fs.rmSync(j.tmp, { force: true })); }
}
module.exports = { ChoirStudio };
