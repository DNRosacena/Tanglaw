'use strict';
const electron = require('electron');
const { app, BrowserWindow, ipcMain, dialog, screen, protocol, session, shell, powerSaveBlocker, desktopCapturer, safeStorage, nativeTheme, net, Menu } = electron;
const fs = require('fs'), fsp = fs.promises, path = require('path'), http = require('http'), os = require('os'), crypto = require('crypto');
const { Readable } = require('stream');
const { importEasyWorship } = require('./lib/easyworship');
const { Encoder } = require('./lib/encoder');
const { Updater } = require('./lib/updater');
const { ChoirStudio } = require('./lib/choir/studio');
const VERSION = require('./package.json').version, T = global.tanglaw || { home: __dirname, dir: path.join(__dirname, 'versions'), own: VERSION, newer: () => false, state: {}, save() {} }; T.version = VERSION;

if (process.env.TANGLAW_DATA) app.setPath('userData', process.env.TANGLAW_DATA);
if (!app.requestSingleInstanceLock()) { app.exit(0); return; } // the running copy comes to the front instead

/* ---------- start-up safety: always show something, and write down what went wrong ---------- */
const LOG = path.join(app.getPath('userData'), 'log.txt'), MARK = path.join(app.getPath('userData'), 'starting');
const log = (...a) => { try { fs.appendFileSync(LOG, `${new Date().toISOString()} ${a.map(x => x instanceof Error ? x.stack : String(x)).join(' ')}\n`); } catch { /* logging must never stop the app */ } };
try { fs.mkdirSync(app.getPath('userData'), { recursive: true }); if (fs.existsSync(LOG) && fs.statSync(LOG).size > 1e6) fs.renameSync(LOG, LOG + '.old'); } catch { /* reported below if it matters */ }
let started = false, gone = 0;
const safe = process.argv.includes('--safe') || (fs.existsSync(MARK) && !T.rolledBack); // the last start never finished
log(`--- Tanglaw ${VERSION} on ${process.platform} ${os.release()}, Electron ${process.versions.electron}${safe ? ', safe mode' : ''}`);
if (T.rolledBack) log('version', T.rolledBack, 'did not start, using', VERSION); if (T.error) log('launcher', T.error);
try { fs.writeFileSync(MARK, ''); } catch (e) { log('mark', e); }
if (safe) app.disableHardwareAcceleration();
process.on('uncaughtException', e => { log('error', e); if (!started) { dialog.showErrorBox('Tanglaw could not start', `${e.message}\n\nDetails are in:\n${LOG}`); app.exit(1); } });
process.on('unhandledRejection', e => log('rejection', e));
app.on('child-process-gone', (e, d) => log('process ended', d.type, d.name || '', d.reason, d.exitCode));
const restart = args => { app.releaseSingleInstanceLock(); app.relaunch({ args: [...process.argv.slice(1).filter(a => a !== '--safe' && !a.startsWith('--home=')), ...args], ...(T.home !== path.dirname(process.execPath) && app.isPackaged ? { execPath: path.join(T.home, path.basename(process.execPath)) } : {}) }); app.exit(0); };
function watchStart() {
  setTimeout(async () => {
    if (started || !operator || operator.isDestroyed()) return; log('start is taking longer than 25 seconds');
    const r = await dialog.showMessageBox(operator, { type: 'warning', buttons: ['Keep waiting', 'Start in safe mode', 'Show the log'], defaultId: 0, cancelId: 0, message: 'Tanglaw is taking too long to start', detail: 'Safe mode starts without the graphics card and without cameras. Your songs and settings are kept.' });
    if (started) return; if (r.response === 1) return restart(['--safe']); if (r.response === 2) shell.showItemInFolder(LOG); watchStart();
  }, 25000);
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// A covered window must keep drawing: the online program is composed in the operator window.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,WebRtcHideLocalIpsWithMdns,LocalNetworkAccessChecks,LocalNetworkAccessChecksWebRTC');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

const APP = path.join(__dirname, 'app');
const DATA = app.getPath('userData');
const LIB = path.join(DATA, 'library'), MEDIA = path.join(LIB, 'media'), BIBLES = path.join(LIB, 'bibles');
for (const d of [MEDIA, BIBLES]) fs.mkdirSync(d, { recursive: true });

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

/* ---------- storage ---------- */
const STORES = ['songs', 'decks', 'media', 'themes', 'settings', 'service', 'scenes', 'usage'];
const cache = {};
function readStore(name) {
  const f = path.join(LIB, name + '.json');
  for (const p of [f, f + '.bak']) {
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { /* try the backup copy */ }
  }
  return null;
}
function writeStore(name, value) {
  const f = path.join(LIB, name + '.json'), tmp = f + '.tmp';
  const fd = fs.openSync(tmp, 'w');
  fs.writeSync(fd, JSON.stringify(value)); fs.fsyncSync(fd); fs.closeSync(fd);
  if (fs.existsSync(f)) fs.copyFileSync(f, f + '.bak');
  fs.renameSync(tmp, f);
}

/* ---------- one file resolver for the app and for phones on the network ---------- */
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', json: 'application/json',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg' };
function resolveFile(pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch { return null; }
  if (p.startsWith('/media/')) {
    const m = (cache.media || []).find(x => x.id === p.slice(7));
    return m ? path.join(MEDIA, path.basename(m.file)) : null;
  }
  const f = path.normalize(path.join(APP, p));
  return f.startsWith(APP + path.sep) ? f : null;
}
function openRange(file, range) {
  let st; try { st = fs.statSync(file); } catch { return null; }
  if (!st.isFile()) return null;
  const headers = { 'Content-Type': TYPES[path.extname(file).slice(1).toLowerCase()] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  let start = 0, end = st.size - 1, status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (m && (m[1] || m[2])) {
    if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, st.size - +m[2]);
    if (start > end) return { status: 416, headers: { 'Content-Range': `bytes */${st.size}` }, body: null };
    status = 206; headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  }
  headers['Content-Length'] = String(Math.max(0, end - start + 1));
  return { status, headers, body: st.size ? fs.createReadStream(file, { start, end }) : null };
}

/* ---------- windows ---------- */
let operator = null; const outs = { room: null, stage: null, hall: null }; let lastFrame = null, rescuing = false;
const outDisplay = { room: null, stage: null, hall: null }; let hallCfg = null;
const webPreferences = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false };
function lock(win) {
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
}
const ICON = path.join(__dirname, 'app/icons', process.platform === 'win32' ? 'tanglaw.ico' : 'tanglaw.png');
// A desktop shortcut with the Tanglaw icon. The icon is kept with the user's data, so it stays when an update removes older versions.
function desktopShortcut() {
  const exe = path.join(T.home, 'Tanglaw.exe'); if (process.platform !== 'win32' || !fs.existsSync(exe)) throw new Error('Tanglaw.exe was not found.');
  const icon = path.join(app.getPath('userData'), 'tanglaw.ico'), file = path.join(app.getPath('desktop'), 'Tanglaw.lnk'); fs.copyFileSync(ICON, icon);
  if (!shell.writeShortcutLink(file, fs.existsSync(file) ? 'replace' : 'create', { target: exe, cwd: T.home, icon, iconIndex: 0, description: 'Worship slides and live streaming' })) throw new Error('Windows did not allow the shortcut.'); return file;
}
function createOperator() {
  nativeTheme.themeSource = LOOKS[readStore('settings')?.look] || 'dark'; // set first, so the window never flashes the wrong colour
  operator = new BrowserWindow({ width: 1440, height: 900, minWidth: 1100, minHeight: 680, show: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#15171a' : '#bfc4cb', title: 'Tanglaw', icon: ICON, autoHideMenuBar: true, webPreferences });
  lock(operator); operator.removeMenu();
  operator.webContents.setWindowOpenHandler(({ url }) => url.split('#')[0] === 'app://tanglaw/popout.html' ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, title: 'Tanglaw', icon: ICON, backgroundColor: nativeTheme.shouldUseDarkColors ? '#15171a' : '#bfc4cb', webPreferences: { ...webPreferences, preload: undefined } } } : { action: 'deny' }); // docks opened in their own window
  operator.maximize(); operator.show(); // shown before it loads, so a slow start is visible
  const wc = operator.webContents, edit = w => w.webContents.on('context-menu', (e, p) => { if (p.isEditable) Menu.buildFromTemplate([{ role: 'undo' }, { type: 'separator' }, { role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { type: 'separator' }, { role: 'selectAll' }]).popup({ window: w }); }); edit(operator); wc.on('did-create-window', edit);
  wc.on('did-fail-load', (e, code, text, url, main) => { log('page failed', code, text, url); if (main && !started) dialog.showErrorBox('Tanglaw could not start', `${text} (${code})\n\nDetails are in:\n${LOG}`); });
  wc.on('preload-error', (e, p, err) => log('preload', err)); wc.on('console-message', e => { if (e.level === 'error') log('page', e.message, e.sourceId + ':' + e.lineNumber); }); wc.on('unresponsive', () => log('window is not responding'));
  operator.loadURL('app://tanglaw/operator.html'); watchStart();
  operator.webContents.on('render-process-gone', (e, d) => {
    log('window process ended', d.reason, d.exitCode); if (!started && ++gone >= 3) { dialog.showErrorBox('Tanglaw could not start', `The window keeps closing (${d.reason}). Open Tanglaw again and it will start in safe mode.\n\nDetails are in:\n${LOG}`); app.exit(1); return; }
    // The projector is a separate process and keeps its last slide while this reloads.
    encoder.stopAll(); if (!rescuing) { rescuing = true; setTimeout(() => { rescuing = false; if (operator && !operator.isDestroyed()) operator.reload(); }, 800); }
  });
  let sure = false;
  operator.on('close', e => {
    if (sure) return;
    const busy = [...encoder.busy(), ...(choir?.making ? ['lyrics video'] : [])]; const live = outs.room;
    if (!busy.length && !live) return;
    e.preventDefault();
    dialog.showMessageBox(operator, { type: 'warning', buttons: ['Keep running', 'Close Tanglaw'], defaultId: 0, cancelId: 0, message: 'Close Tanglaw?', detail: busy.length ? `This stops the ${busy.join(' and ')} and turns off the projector.` : 'This turns off the projector.' })
      .then(r => { if (r.response === 1) { sure = true; operator.close(); } });
  });
  operator.on('closed', () => { operator = null; if (choir) choir.sure = true; app.quit(); });
}
const displays = () => screen.getAllDisplays().map((d, i) => ({ id: d.id, label: `${d.label || 'Screen ' + (i + 1)} (${d.size.width} × ${d.size.height})`, primary: d.id === screen.getPrimaryDisplay().id }));
function tell(ch, v) { if (operator && !operator.isDestroyed()) operator.webContents.send(ch, v); }
function setOut(kind, id) {
  outDisplay[kind] = id;
  const old = outs[kind];
  if (id == null) { if (old) { outs[kind] = null; old.destroy(); } return; }
  const windowed = id === 'window';
  const d = screen.getAllDisplays().find(x => x.id === id);
  if (!windowed && !d) { if (old) { outs[kind] = null; old.destroy(); } return; } // screen unplugged: wait for it to return
  if (old && !windowed && !old._windowed) { old.setBounds(d.bounds); old.setFullScreen(true); return; }
  if (old) { outs[kind] = null; old.destroy(); }
  const win = new BrowserWindow({ ...(windowed ? { width: 960, height: 540 } : { ...d.bounds, frame: false, fullscreen: true, skipTaskbar: true, alwaysOnTop: true }),
    backgroundColor: '#000', show: false, icon: ICON, autoHideMenuBar: true, title: { room: 'Projector', stage: 'Stage screen', hall: 'Main hall' }[kind], webPreferences });
  win._windowed = windowed; outs[kind] = win; lock(win); win.removeMenu();
  win.loadURL(`app://tanglaw/${kind}.html`);
  win.once('ready-to-show', () => { win.showInactive(); if (operator) operator.focus(); });
  win.webContents.on('render-process-gone', () => setTimeout(() => { if (!win.isDestroyed()) win.reload(); }, 300));
  win.on('closed', () => { if (outs[kind] === win) { outs[kind] = null; outDisplay[kind] = null; tell('out-closed', kind); } });
}
function broadcast(ch, v) { for (const w of Object.values(outs)) if (w && !w.isDestroyed()) w.webContents.send(ch, v); }

/* ---------- phones, stage tablets ---------- */
let server = null, key = null, viewKey = null, code = null, misses = []; const clients = new Set(), viewers = new Map();
setInterval(() => { for (const c of [...clients, ...viewers.values()]) c.write(':\n\n'); }, 10000).unref(); // notices screens that vanished from the Wi-Fi
function lanAddress() {
  const all = Object.values(os.networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal);
  return (all.find(a => a.address.startsWith('192.168.')) || all[0] || { address: '127.0.0.1' }).address;
}
const PUBLIC = /^\/(hall|hall\.js|tv|tv\.js|bg\/[\w-]+\.\w+|icons\/[\w-]+\.\w+|remote\.html|stage\.html|remote\.js|stage-page\.js|screen\.js|link\.js|screen\.css|fonts\/[\w-]+\.woff2)$/;
function handleHttp(req, res) {
  const u = new URL(req.url, 'http://x');
  const send = (s, t) => { res.writeHead(s, { 'Content-Type': 'text/plain' }); res.end(t); };
  const same = want => { const a = Buffer.from(u.searchParams.get('key') || ''), b = Buffer.from(want); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  const ok = same(key) || (same(viewKey) && (u.pathname === '/events' || u.pathname === '/rtc' || u.pathname.startsWith('/media/'))); // a TV can watch but not control
  if (u.pathname === '/tv-code') { // the short code is safe because guesses are limited
    misses = misses.filter(t => t > Date.now() - 60000); if (misses.length >= 8) return send(429, 'Wait a minute, then try again.');
    if (u.searchParams.get('code') !== code) { misses.push(Date.now()); return send(403, 'That code is not right.'); } return send(200, viewKey);
  }
  if (PUBLIC.test(u.pathname) && req.method === 'GET') { /* static page, no data in it */ }
  else if (!ok) return send(403, 'Scan the code in Tanglaw again.');
  if (u.pathname === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`data: ${JSON.stringify(lastFrame && { ...lastFrame, sent: Date.now() })}\n\n`); clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  if (u.pathname === '/rtc' && req.method === 'GET') { // second hall: this channel only sets up the call, the video goes directly between the PCs
    if (viewers.size >= 8) return send(503, 'Too many screens are connected.');
    const id = crypto.randomUUID(); res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    viewers.set(id, res); res.write(`data: ${JSON.stringify({ type: 'hello', id })}\n\n`);
    req.on('close', () => { viewers.delete(id); tell('rtc', { id, type: 'leave' }); }); return;
  }
  if (u.pathname === '/rtc' && req.method === 'POST') {
    const id = u.searchParams.get('id'); if (!viewers.has(id)) return send(410, 'Reconnect');
    let b = ''; req.on('data', c => { b += c; if (b.length > 40000) req.destroy(); });
    req.on('end', () => { try { const m = JSON.parse(b); if (['join', 'answer', 'ice'].includes(m.type)) tell('rtc', { id, type: m.type, sdp: m.sdp, ice: m.ice, send: !!m.send }); send(200, 'ok'); } catch { send(400, 'bad'); } });
    return;
  }
  if (u.pathname === '/cmd' && req.method === 'POST') {
    let b = ''; req.on('data', c => { b += c; if (b.length > 2000) req.destroy(); });
    req.on('end', () => { try { const c = JSON.parse(b); if (['next', 'prev', 'slide', 'item', 'mode'].includes(c.do)) tell('remote', { do: c.do, value: c.value }); send(200, 'ok'); } catch { send(400, 'bad'); } });
    return;
  }
  const f = resolveFile(u.pathname === '/tv' || u.pathname === '/hall' ? u.pathname + '.html' : u.pathname), r = f && openRange(f, req.headers.range);
  if (!r) return send(404, 'Not found');
  res.writeHead(r.status, r.headers); if (r.body) { r.body.on('error', () => res.destroy()); res.on('close', () => r.body.destroy()); r.body.pipe(res); } else res.end();
}
function setServer(on) {
  if (!on) { if (server) { for (const c of [...clients, ...viewers.values()]) c.end(); clients.clear(); viewers.clear(); server.close(); server.closeAllConnections(); server = null; } return Promise.resolve(null); }
  key ||= (cache.settings && cache.settings.remoteKey) || crypto.randomBytes(9).toString('base64url');
  viewKey ||= crypto.createHmac('sha256', key).update('tv').digest('base64url').slice(0, 16); code ||= String(100000 + parseInt(crypto.createHmac('sha256', key).update('code').digest('hex').slice(0, 8), 16) % 900000);
  const info = () => ({ code, base: `http://${lanAddress()}:${server.address().port}`, key });
  if (server) return Promise.resolve(info());
  return new Promise((ok, no) => {
    const s = http.createServer(handleHttp);
    s.once('error', e => no(e.code === 'EADDRINUSE' ? new Error('Port 7788 is used by another program.') : e));
    s.listen(7788, '0.0.0.0', () => { server = s; ok(info()); });
  });
}

/* ---------- media import ---------- */
const KIND = ext => /^(jpe?g|png|gif|webp|bmp)$/.test(ext) ? 'image' : /^(mp4|m4v|mov|webm|mkv)$/.test(ext) ? 'video' : /^(mp3|wav|m4a|ogg)$/.test(ext) ? 'audio' : null;
async function addMedia(src) {
  const ext = path.extname(src).slice(1).toLowerCase(), kind = KIND(ext); if (!kind) return null;
  const id = crypto.randomUUID(), file = `${id}.${ext}`;
  await fsp.copyFile(src, path.join(MEDIA, file));
  return { id, file, kind, name: path.basename(src, path.extname(src)), loop: kind === 'video', fit: 'cover' };
}
const pick = async (o) => { const r = await dialog.showOpenDialog(operator, o); return r.canceled ? [] : r.filePaths; };

/* ---------- encoder ---------- */
const ffmpegPath = process.platform === 'win32' ? path.join(process.resourcesPath && app.isPackaged ? process.resourcesPath : path.join(__dirname, 'bin'), 'ffmpeg.exe') : 'ffmpeg';
const encoder = new Encoder(ffmpegPath, s => tell('encoder', s));

/* ---------- requests from the windows ---------- */
const LOOKS = { system: 'system', light: 'light', dark: 'dark' };
const isOp = e => operator && e.sender === operator.webContents;
const handle = (ch, fn) => ipcMain.handle(ch, (e, ...a) => { if (!isOp(e)) throw new Error('Not allowed'); return fn(...a); });
handle('load', () => {
  for (const s of STORES) cache[s] = readStore(s);
  const bibles = [...['kjv.json', 'adb.json'].map(f => path.join(__dirname, 'data', f)), ...fs.readdirSync(BIBLES).filter(f => f.endsWith('.json')).map(f => path.join(BIBLES, f))];
  const meta = [];
  for (const f of bibles) try { const fd = fs.openSync(f), b = Buffer.alloc(600), n = fs.readSync(fd, b, 0, 600); fs.closeSync(fd); const m = JSON.parse(b.toString('utf8', 0, n).split(',"books"')[0] + '}'); bibleFiles[m.id] = f; meta.push({ ...m, own: f.startsWith(BIBLES) }); } catch { /* skip a damaged file */ }
  return { ...cache, bibles: meta, displays: displays(), videos: app.getPath('videos') };
});
const bibleFiles = {};
handle('save', (name, v) => { if (!STORES.includes(name)) throw new Error('Unknown store'); cache[name] = v; writeStore(name, v); });
handle('hymns', () => JSON.parse(fs.readFileSync(path.join(__dirname, 'data/hymns.json'), 'utf8')));
handle('bible', id => JSON.parse(fs.readFileSync(bibleFiles[id], 'utf8')));
handle('bible-add', b => { const id = 'own-' + crypto.randomUUID(), f = path.join(BIBLES, id + '.json'); const o = { id, name: b.name, abbr: b.abbr, lang: b.lang || '', books: b.books }; fs.writeFileSync(f, JSON.stringify(o)); bibleFiles[id] = f; return { id, name: o.name, abbr: o.abbr, lang: o.lang, own: true }; });
handle('bible-remove', id => { const f = bibleFiles[id]; if (f && f.startsWith(BIBLES)) { fs.unlinkSync(f); delete bibleFiles[id]; } });
handle('pick-media', async () => { const out = []; for (const f of await pick({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Pictures, videos and audio', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'mp4', 'm4v', 'mov', 'webm', 'mkv', 'mp3', 'wav', 'm4a', 'ogg'] }] })) { const m = await addMedia(f); if (m) out.push(m); } return out; });
handle('page-image', async bytes => { const id = crypto.randomUUID(), file = id + '.jpg'; await fsp.writeFile(path.join(MEDIA, file), Buffer.from(bytes)); return { id, file, kind: 'image', hidden: true, name: 'Page', fit: 'contain' }; });
handle('media-remove', async id => { const m = (cache.media || []).find(x => x.id === id); if (m) await fsp.rm(path.join(MEDIA, path.basename(m.file)), { force: true }); });
handle('pick-text', async (title, extensions) => { const out = []; for (const f of await pick({ title, properties: ['openFile', 'multiSelections'], filters: [{ name: title, extensions }] })) out.push({ name: path.basename(f, path.extname(f)), ext: path.extname(f).slice(1).toLowerCase(), text: await fsp.readFile(f, 'utf8') }); return out; });
handle('pick-pdf', async () => { const [f] = await pick({ properties: ['openFile'], filters: [{ name: 'PDF', extensions: ['pdf'] }] }); return f ? { name: path.basename(f, path.extname(f)), bytes: await fsp.readFile(f) } : null; });
handle('import-easyworship', async () => {
  const guess = 'C:\\Users\\Public\\Documents\\Softouch\\Easyworship';
  const [d] = await pick({ title: 'Choose your EasyWorship folder', properties: ['openDirectory'], ...(fs.existsSync(guess) ? { defaultPath: guess } : {}) });
  return d ? importEasyWorship(d) : null;
});
handle('service-save', async (svc) => { const r = await dialog.showSaveDialog(operator, { defaultPath: path.join(app.getPath('documents'), (svc.name || 'Service').replace(/[^\p{L}\p{N} ._-]/gu, '') + '.tanglaw'), filters: [{ name: 'Tanglaw service', extensions: ['tanglaw'] }] }); if (r.canceled) return false; await fsp.writeFile(r.filePath, JSON.stringify(svc)); return true; });
handle('service-open', async () => { const [f] = await pick({ properties: ['openFile'], filters: [{ name: 'Tanglaw service', extensions: ['tanglaw'] }] }); return f ? JSON.parse(await fsp.readFile(f, 'utf8')) : null; });
handle('csv-save', async (name, text) => { const r = await dialog.showSaveDialog(operator, { defaultPath: path.join(app.getPath('documents'), name) }); if (!r.canceled) await fsp.writeFile(r.filePath, '\ufeff' + text); return !r.canceled; });
handle('backup', async () => { const [d] = await pick({ title: 'Where should the backup go?', properties: ['openDirectory', 'createDirectory'] }); if (!d) return null; const to = path.join(d, 'Tanglaw backup ' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')); await fsp.cp(LIB, to, { recursive: true, filter: s => !s.endsWith('.tmp') }); return to; });
handle('restore', async () => { const [d] = await pick({ title: 'Choose a Tanglaw backup folder', properties: ['openDirectory'] }); if (!d) return false; if (!fs.existsSync(path.join(d, 'songs.json')) && !fs.existsSync(path.join(d, 'themes.json'))) throw new Error('That folder is not a Tanglaw backup.'); await fsp.cp(d, LIB, { recursive: true, force: true }); return true; });
handle('pick-folder', async () => (await pick({ properties: ['openDirectory', 'createDirectory'] }))[0] || null);
handle('open-folder', p => { if (p && fs.existsSync(p) && fs.statSync(p).isDirectory()) shell.openPath(p); });
handle('set-out', (kind, id) => { if (kind in outs) setOut(kind, id); });
/* The Choir window makes lyrics videos and scores. A finished video goes straight into Media. */
let choir = null; handle('choir-window', () => { choir ||= new ChoirStudio({ electron, lib: LIB, root: __dirname, ffmpeg: ffmpegPath, icon: ICON, log, dark: () => nativeTheme.shouldUseDarkColors, lock, added: async f => { const m = await addMedia(f); if (m) { m.loop = false; tell('media-new', m); } } }); choir.open(); });
let cpuWas = null;
handle('cpu', () => { const t = os.cpus().reduce((a, c) => { const all = Object.values(c.times).reduce((x, y) => x + y); return [a[0] + all, a[1] + c.times.idle]; }, [0, 0]), w = cpuWas; cpuWas = t; return w && t[0] > w[0] ? Math.round(100 * (1 - (t[1] - w[1]) / (t[0] - w[0]))) : 0; });
handle('displays', displays);
const updater = new Updater({ T, log, notify: v => tell('update', v), base: process.env.TANGLAW_UPDATES, fetch: (u, o) => net.fetch(u, o) });
handle('version', () => ({ version: VERSION, windows: process.platform === 'win32', intro: !process.env.TANGLAW_NO_INTRO, rolledBack: T.rolledBack }));
handle('update-check', () => updater.check());
handle('update-install', () => updater.install());
handle('started', () => { started = true; log('started'); try { updater.confirm(); } catch (e) { log('confirm', e); } fs.rmSync(MARK, { force: true }); });
handle('safe', () => safe); handle('shortcut', () => desktopShortcut()); handle('show-log', () => shell.showItemInFolder(LOG)); handle('restart', s => restart(s ? ['--safe'] : []));
handle('look', v => { nativeTheme.themeSource = LOOKS[v] || 'system'; });
/* This PC joins another Tanglaw. The window reaches the other PC through /link/, so it can only talk to the address the operator typed. */
handle('hall-join', c => {
  setOut('hall', null); hallCfg = null; if (!c) return;
  const m = /^(?:http:\/\/)?([\w.-]+)(?::(\d{1,5}))?(?:\/.*)?$/.exec(String(c.address || '').trim()); if (!m) throw new Error('Type the address as shown in the main hall, for example 192.168.1.5:7788.');
  hallCfg = { host: m[1], port: +(m[2] || 7788), page: { code: String(c.code || '').trim(), cam: c.cam || '', mic: c.mic || '', echo: c.echo !== false } }; setOut('hall', c.display);
});
ipcMain.handle('hall-config', e => { if (!outs.hall || e.sender !== outs.hall.webContents || !hallCfg) throw new Error('Not allowed'); return hallCfg.page; });
ipcMain.on('hall-state', (e, s) => { if (outs.hall && e.sender === outs.hall.webContents) tell('hall-state', s); });
ipcMain.on('room-rtc', (e, m) => { if (isOp(e)) { if (outs.room && !outs.room.isDestroyed()) outs.room.webContents.send('room-rtc', m); } else if (outs.room && e.sender === outs.room.webContents) tell('room-rtc', m); });
function proxy(req, pathname, search) {
  return new Promise(async ok => {
    const fail = () => ok(new Response('Cannot reach the main hall', { status: 502 })); if (!hallCfg || !/^\/(rtc|tv-code|hall-check)$/.test(pathname)) return ok(new Response('Not found', { status: 404 }));
    const body = req.method === 'POST' ? Buffer.from(await req.arrayBuffer()) : null;
    const r = http.request({ host: hallCfg.host, port: hallCfg.port, path: pathname + search, method: req.method, headers: body ? { 'Content-Length': body.length } : {} }, res => { r.setTimeout(pathname === '/rtc' && !body ? 25000 : 8000); res.on('error', () => {}); ok(new Response(Readable.toWeb(res), { status: res.statusCode, headers: { 'Content-Type': res.headers['content-type'] || 'text/plain' } })); });
    r.setTimeout(6000, () => r.destroy()); r.on('error', fail); req.signal?.addEventListener('abort', () => r.destroy()); r.end(body || undefined);
  });
}
handle('server', setServer);
handle('screens', async () => (await desktopCapturer.getSources({ types: ['screen', 'window'], thumbnailSize: { width: 0, height: 0 } })).map(s => ({ id: s.id, name: s.name })));
/* The stream key is encrypted by Windows, never sent back to the window, and left out of backups. */
const KEYF = path.join(DATA, 'stream-key'); let streamKey = null;
const loadKey = () => { if (streamKey === null) { try { streamKey = safeStorage.decryptString(fs.readFileSync(KEYF)); } catch { streamKey = ''; } } return streamKey; };
handle('key-set', k => { streamKey = String(k || '').trim(); if (streamKey && safeStorage.isEncryptionAvailable()) fs.writeFileSync(KEYF, safeStorage.encryptString(streamKey)); else fs.rmSync(KEYF, { force: true }); return !!streamKey; });
handle('key-has', () => !!loadKey());
handle('enc-start', o => encoder.start(o.job === 'stream' ? { ...o, url: String(o.server || '').trim().replace(/\/+$/, '') + (loadKey() ? '/' + loadKey() : '') } : o));
handle('enc-stop', job => encoder.stop(job));
ipcMain.on('enc-data', (e, job, buf) => { if (isOp(e)) encoder.write(job, buf); });
ipcMain.on('frame', (e, f) => { if (!isOp(e)) return; f.sent = Date.now(); lastFrame = f; broadcast('frame', f); const s = `data: ${JSON.stringify(f)}\n\n`; for (const c of clients) c.write(s); });
ipcMain.on('rtc', (e, m) => { if (isOp(e)) viewers.get(m.id)?.write(`data: ${JSON.stringify(m)}\n\n`); });
ipcMain.on('media-cmd', (e, c) => { if (isOp(e)) broadcast('media-cmd', c); });
ipcMain.on('media-status', (e, s) => { if (outs.room && e.sender === outs.room.webContents) tell('media-status', s); });
ipcMain.on('ready', e => e.sender.send('frame', lastFrame));

app.on('second-instance', () => { if (operator && !operator.isDestroyed()) { if (operator.isMinimized()) operator.restore(); operator.show(); operator.focus(); } });
app.whenReady().then(() => {
  protocol.handle('app', req => {
    const u = new URL(req.url); if (u.pathname.startsWith('/link/')) return proxy(req, u.pathname.slice(5), u.search);
    const f = u.pathname.startsWith('/choir/') ? choir?.serve(u.pathname) : resolveFile(u.pathname), r = f && openRange(f, req.headers.get('range'));
    if (!r) return new Response('Not found', { status: 404 });
    return new Response(r.body ? Readable.toWeb(r.body) : null, { status: r.status, headers: r.headers });
  });
  const allowed = new Set(['media', 'display-capture', 'fullscreen', 'clipboard-sanitized-write']);
  session.defaultSession.setPermissionRequestHandler((wc, p, cb) => cb(allowed.has(p) && !!((operator && wc === operator.webContents) || (outs.hall && wc === outs.hall.webContents))));
  session.defaultSession.setPermissionCheckHandler((wc, p) => allowed.has(p));
  powerSaveBlocker.start('prevent-display-sleep');
  createOperator();
  const replug = () => { for (const k of Object.keys(outs)) if (typeof outDisplay[k] === 'number') setOut(k, outDisplay[k]); tell('displays', displays()); };
  screen.on('display-added', replug); screen.on('display-removed', replug); screen.on('display-metrics-changed', replug);
});
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => encoder.stopAll());
