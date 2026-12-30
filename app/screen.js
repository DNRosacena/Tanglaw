// Draws a frame on a 1920×1080 surface. Used by the projector and the operator's monitors.
const FONT = f => `"${f || 'Archivo'}", Archivo, "Segoe UI", sans-serif`;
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
    const fit = f.slide.media && (f.slide.media.fit || 'cover'), cKey = f.mode === 'clear' ? 'clear' : JSON.stringify([f.slide.media ? { ...f.slide, media: { ...f.slide.media, fit: 0 } } : f.slide, f.theme]);
    if (cKey !== this.cKey) { this.cKey = cKey; clearInterval(this.tick); this.player = this.liveEl = this.mediaEl = null; this.refit = null; this.swap(this.content, f.mode === 'clear' ? null : this.makeContent(f), this.started ? fade : 0); }
    if (this.mediaEl) this.mediaEl.style.objectFit = fit; // changing the shape never restarts a video
    this.black.style.opacity = f.mode === 'black' || (f.mode === 'logo' && !f.logo) ? 1 : 0;
    if (f.logo && this.logoId !== f.logo) { this.logoId = f.logo; const i = new Image(); i.src = mediaUrl({ id: f.logo }); this.logo.textContent = ''; this.logo.append(i); }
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
      if (m.kind !== 'audio') { d.style.background = '#000'; el.className = 'bgm'; this.mediaEl = el; el.style.objectFit = m.fit || 'cover'; }
      el.src = mediaUrl(m); d.append(el); return d;
    }
    if (s.kind === 'live') { const el = this.liveEl = document.createElement('video'); el.autoplay = true; el.muted = !this.audio; el.className = 'bgm'; d.style.background = '#000'; el.srcObject = this.live || null; d.append(el); return d; }
    if (s.kind === 'none') return null;
    const w = document.createElement('div'); w.className = 'words'; const mg = t.margin ?? 110; w.style.top = w.style.bottom = mg * .75 + 'px'; w.style.left = w.style.right = mg + 'px';
    Object.assign(w.style, { fontFamily: FONT(t.font), fontWeight: t.weight || 600, color: t.color || '#fff', textAlign: t.align || 'center', textTransform: t.upper ? 'uppercase' : 'none', textShadow: t.shadow === false ? 'none' : '0 3px 10px rgba(0,0,0,.6), 0 0 3px rgba(0,0,0,.7)' });
    const body = document.createElement('div'); body.className = 'body'; body.style.alignItems = s.text2 ? 'flex-start' : { top: 'flex-start', bottom: 'flex-end' }[t.valign] || 'center';
    const cols = [s.text || '', ...(s.text2 ? [s.text2] : [])].map(x => { const c = document.createElement('div'); c.textContent = x; body.append(c); return c; });
    w.append(body);
    if (s.caption) { const c = document.createElement('div'); c.className = 'cap'; c.textContent = s.caption; c.style.fontSize = (t.capSize || 34) + 'px'; w.append(c); }
    d.append(w);
    let max = t.size || 84;
    if (s.kind === 'timer') { max = 330; const show = () => { const left = s.endAt - Date.now(); cols[0].textContent = left > 0 ? clockText(left) : s.doneText || '0:00'; }; show(); this.tick = setInterval(() => { show(); if (s.endAt < Date.now() && !this.doneFit) { this.doneFit = s.endAt; fit(); } }, 250); cols[0].style.fontVariantNumeric = 'tabular-nums'; }
    const fit = () => { if (!body.clientHeight) return; let lo = 16, hi = max; const ok = n => { body.style.fontSize = n + 'px'; return cols.every(c => c.scrollHeight <= body.clientHeight && c.scrollWidth <= c.clientWidth); }; if (ok(hi)) return; while (hi - lo > 1) { const m = (lo + hi) >> 1; ok(m) ? lo = m : hi = m; } body.style.fontSize = lo + 'px'; };
    this.refit = fit; queueMicrotask(fit); document.fonts.load(`${t.weight || 600} 40px "${t.font || 'Archivo'}"`).then(fit);
    return d;
  }
  setLive(stream) { this.live = stream; if (this.liveEl) this.liveEl.srcObject = stream || null; } // the camera of the second hall
  command(c) { const v = this.player; if (!v) return; if (c.do === 'play') v.play(); if (c.do === 'pause') v.pause(); if (c.do === 'seek') v.currentTime = c.value; if (c.do === 'volume') v.volume = c.value; }
}
