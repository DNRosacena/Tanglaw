// Draws a frame on a 1920×1080 surface. Used by the projector and the operator's monitors.
// The words of a slide. A theme can put the translation after the verse and leave only the reference below.
const wordsOf = (s, t) => { const tag = t.verTag && s.abbr; return { texts: [s.text || '', ...(s.text2 ? [s.text2] : [])], tags: tag ? s.abbr.map(a => `(${a.replace(/ /g, '\u00a0')})`) : [], cap: tag ? s.bare : s.caption }; };
const FONT = f => `"${f || 'Archivo'}", ${f === 'Tahoma' ? 'Verdana, "DejaVu Sans", ' : ''}Archivo, "Segoe UI", sans-serif`;
let netKey = ''; // set on TVs, which must prove they may read the media library
const mediaUrl = m => m.url || '/media/' + m.id + (netKey && '?key=' + netKey);
function clockText(ms) { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), p = n => String(n).padStart(2, '0'); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; }
class Screen {
  constructor(host, { audio = false, onStatus = null } = {}) {
    this.audio = audio; this.onStatus = onStatus; host.classList.add('scr-host');
    this.root = document.createElement('div'); this.root.className = 'scr'; host.append(this.root);
    for (const n of ['bg', 'content', 'alert', 'logo', 'black']) { this[n] = document.createElement('div'); this[n].className = n; this.root.append(this[n]); }
    const size = () => { const s = Math.min(host.clientWidth / 1920, host.clientHeight / 1080) || .1; this.root.style.transform = `translate(${(host.clientWidth - 1920 * s) / 2}px,${(host.clientHeight - 1080 * s) / 2}px) scale(${s})`; };
    if (window.ResizeObserver) new ResizeObserver(size).observe(host); addEventListener('resize', size); size();
    document.fonts.ready.then(() => this.refit && this.refit());
    if (onStatus) setInterval(() => { const v = this.player; if (v) onStatus({ t: v.currentTime, d: v.duration || 0, paused: v.paused, ended: v.ended }); }, 500);
  }
  swap(layer, node, ms) {
    const old = [...layer.children];
    if (node) { node.classList.add('lay'); node.style.transitionDuration = ms + 'ms'; if (ms) { node.style.opacity = 0; } layer.append(node); if (ms) { node.offsetWidth; node.style.opacity = 1; } }
    for (const o of old) {
      if (!ms) { kill(o); continue; }
      o.style.transitionDuration = ms + 'ms'; if (layer !== this.bg || !node) o.style.opacity = 0;
      setTimeout(() => kill(o), ms + 60);
    }
    function kill(o) { o.querySelectorAll('video,audio').forEach(v => { v.pause(); v.srcObject = null; v.removeAttribute('src'); v.load(); }); o.remove(); }
  }
  apply(f) {
    if (!f) f = { mode: 'black', slide: { kind: 'none' }, theme: {}, bg: {} };
    const fade = f.theme.fade ?? 350, off = f.mode !== 'show';
    const bgKey = JSON.stringify(f.bg);
    if (bgKey !== this.bgKey) { this.bgKey = bgKey; this.swap(this.bg, this.makeBg(f.bg), this.started ? fade : 0); }
    const cKey = f.mode === 'clear' ? 'clear' : JSON.stringify([f.slide.media ? { ...f.slide, media: { ...f.slide.media, fit: 0, at: 0 } } : f.slide, f.theme]);
    if (cKey !== this.cKey) { this.cKey = cKey; clearInterval(this.tick); this.player = this.liveEl = this.mediaEl = null; this.refit = null; this.swap(this.content, f.mode === 'clear' ? null : this.makeContent(f), this.started ? fade : 0); }
    if (this.mediaEl) { this.mediaEl.how = f.slide.media; this.place(this.mediaEl); } // moving or reshaping never restarts a video
    this.black.style.opacity = f.mode === 'black' || (f.mode === 'logo' && !f.logo) ? 1 : 0;
    if (f.logo && this.logoId !== f.logo) { this.logoId = f.logo; const i = this.logoEl = new Image(), box = document.createElement('div'); i.style.cssText = 'position:absolute;object-fit:fill;max-width:none'; box.style.cssText = 'position:absolute;overflow:hidden'; i.onload = () => this.place(i); i.src = mediaUrl({ id: f.logo }); box.append(i); this.logo.textContent = ''; this.logo.append(box); }
    if (f.logo && this.logoEl) { this.logoEl.how = { fit: f.logoAt ? 'fill' : 'contain', at: f.logoAt }; this.place(this.logoEl); }
    this.logo.style.opacity = f.mode === 'logo' && f.logo ? 1 : 0;
    if (f.alert) this.alert.textContent = f.alert.text; this.alert.classList.toggle('on', !!f.alert && f.mode !== 'black');
    if (this.player) this.player.muted = !this.audio || off; if (this.liveEl) this.liveEl.muted = !this.audio || off;
    this.started = true;
  }
  makeBg(b) {
    const d = document.createElement('div'); d.style.background = b.color || '#000';
    if (b.kind === 'image' || b.kind === 'video') { const m = document.createElement(b.kind === 'video' ? 'video' : 'img'); m.className = 'bgm'; if (b.kind === 'video') { m.muted = m.loop = m.autoplay = true; } m.src = mediaUrl(b); d.append(m); }
    if (b.dim) { const x = document.createElement('div'); x.className = 'dim'; x.style.opacity = b.dim; d.append(x); }
    return d;
  }
  makeContent(f) {
    const s = f.slide, t = f.theme, d = document.createElement('div');
    if (s.kind === 'media') {
      const m = s.media, el = document.createElement(m.kind === 'image' ? 'img' : m.kind);
      if (m.kind !== 'image') { el.loop = !!m.loop; el.autoplay = true; el.muted = !this.audio; this.player = el; }
      if (m.kind !== 'audio') { d.style.background = '#000'; el.className = 'bgm'; el.style.cssText = 'position:absolute;object-fit:fill;max-width:none'; const box = document.createElement('div'); box.style.cssText = 'position:absolute;overflow:hidden'; box.append(el); d.append(box); this.mediaEl = el; el.how = m; el.onload = el.onloadedmetadata = () => this.place(el); el.src = mediaUrl(m); return d; }
      el.src = mediaUrl(m); d.append(el); return d;
    }
    if (s.kind === 'live') { const el = this.liveEl = document.createElement('video'); el.autoplay = true; el.muted = !this.audio; el.className = 'bgm'; d.style.background = '#000'; el.srcObject = this.live || null; d.append(el); return d; }
    if (s.kind === 'none') return null;
    const w = document.createElement('div'); w.className = 'words'; const mg = t.margin ?? 110; w.style.top = w.style.bottom = mg * .75 + 'px'; w.style.left = w.style.right = mg + 'px';
    Object.assign(w.style, { fontFamily: FONT(t.font), fontWeight: t.weight || 600, color: t.color || '#fff', textAlign: t.align || 'center', textTransform: t.upper ? 'uppercase' : 'none', textShadow: t.outline ? [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]].map(([x, y]) => `${x * .038}em ${y * .038}em .012em rgba(0,6,24,.9)`).join(',') + ', .05em .07em .09em rgba(0,0,0,.55)' : t.shadow === false ? 'none' : '0 3px 10px rgba(0,0,0,.6), 0 0 3px rgba(0,0,0,.7)' });
    const body = document.createElement('div'); body.className = 'body'; body.style.alignItems = s.text2 ? 'flex-start' : { top: 'flex-start', bottom: 'flex-end' }[t.valign] || 'center';
    const W = wordsOf(s, t), cols = W.texts.map((x, i) => { const c = document.createElement('div'); c.textContent = x; if (W.tags[i]) { const g = document.createElement('span'); g.style.fontSize = '.8em'; g.style.whiteSpace = 'nowrap'; g.textContent = W.tags[i]; c.append(' ', g); } body.append(c); return c; }), under = t.place === 'under' && s.kind === 'text'; let cap = null;
    if (under) { body.style.flex = 'none'; cols.forEach(c => { c.style.textWrap = 'wrap'; }); body.style.alignItems = 'flex-start'; w.style.justifyContent = { top: 'flex-start', bottom: 'flex-end' }[t.valign] || 'center'; }
    w.append(body);
    if (W.cap) { const c = cap = document.createElement('div'); c.className = 'cap'; c.textContent = W.cap; c.style.fontSize = (t.capSize || 34) + 'px'; if (t.capAlign) c.style.textAlign = t.capAlign; if (under) { c.style.padding = 0; c.style.opacity = 1; } w.append(c); }
    d.append(w);
    let max = t.size || 84;
    if (s.kind === 'timer') { max = 330; const show = () => { const left = s.endAt - Date.now(); cols[0].textContent = left > 0 ? clockText(left) : s.doneText || '0:00'; }; show(); this.tick = setInterval(() => { show(); if (s.endAt < Date.now() && !this.doneFit) { this.doneFit = s.endAt; fit(); } }, 250); cols[0].style.fontVariantNumeric = 'tabular-nums'; }
    const fit = () => { if (!w.clientHeight) return; let lo = 16, hi = max; const ok = n => { body.style.fontSize = n + 'px'; if (under && cap) cap.style.fontSize = Math.max(26, n * (t.capSize || 34) / max) + 'px'; const room = under ? w.clientHeight - (cap ? cap.offsetHeight : 0) : body.clientHeight; return cols.every(c => c.scrollHeight <= room && c.scrollWidth <= c.clientWidth); }; if (ok(hi)) return; while (hi - lo > 1) { const m = (lo + hi) >> 1; ok(m) ? lo = m : hi = m; } ok(lo); };
    this.refit = fit; queueMicrotask(fit); document.fonts.load(`${t.weight || 600} 40px "${t.font || 'Archivo'}"`).then(fit);
    return d;
  }
  setLive(stream) { this.live = stream; if (this.liveEl) this.liveEl.srcObject = stream || null; } // the camera of the second hall
  // Puts a picture or video into its box: crop first, then fit, fill or stretch.
  place(el) {
    const m = el.how, a = m.at || { x: 0, y: 0, w: 1, h: 1 }, c = a.crop || { l: 0, t: 0, r: 0, b: 0 }, W = a.w * 1920, H = a.h * 1080, iw = el.videoWidth || el.naturalWidth, ih = el.videoHeight || el.naturalHeight, b = el.parentNode; if (!b) return;
    b.style.left = a.x * 100 + '%'; b.style.top = a.y * 100 + '%'; b.style.width = a.w * 100 + '%'; b.style.height = a.h * 100 + '%'; if (!iw) return;
    const cw = iw * (1 - c.l - c.r), ch = ih * (1 - c.t - c.b); let kx = W / cw, ky = H / ch; if (m.fit !== 'fill') kx = ky = m.fit === 'contain' ? Math.min(kx, ky) : Math.max(kx, ky);
    el.style.width = iw * kx + 'px'; el.style.height = ih * ky + 'px'; el.style.left = (W - cw * kx) / 2 - c.l * iw * kx + 'px'; el.style.top = (H - ch * ky) / 2 - c.t * ih * ky + 'px'; el.style.clipPath = `inset(${c.t * 100}% ${c.r * 100}% ${c.b * 100}% ${c.l * 100}%)`;
  }
  command(c) { const v = this.player; if (!v) return; if (c.do === 'play') v.play(); if (c.do === 'pause') v.pause(); if (c.do === 'seek') v.currentTime = c.value; if (c.do === 'volume') v.volume = c.value; }
}
