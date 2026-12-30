// The online program: cameras, slides and audio composed into one picture and one sound track.
const uid = () => crypto.randomUUID();
const startAt = (sdp, kbps) => sdp.replace(/(a=fmtp:\d+ [^\r\n]*(?:profile-level-id|level-asymmetry)[^\r\n]*)/g, `$1;x-google-start-bitrate=${Math.round(kbps)}`);
class Mixer {
  constructor(get) {
    this.get = get; // () => ({ scenes, settings })
    this.canvas = document.createElement('canvas'); this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.old = document.createElement('canvas'); this.octx = this.old.getContext('2d', { alpha: false });
    this.now = document.createElement('canvas'); this.nctx = this.now.getContext('2d', { alpha: false });
    this.cams = new Map(); this.pics = new Map(); this.vids = new Map(); this.text = new Map(); this.inputs = new Map();
    this.frame = null; this.scene = null; this.prev = null; this.fadeAt = 0; this.on = false; this.jobs = {}; this.halls = new Map(); this.back = null; this.roomPc = null; this.edit = null; this.player = null;
    this.size(); this.worker = new Worker('ticker.js'); this.worker.onmessage = () => { // when the PC falls behind, late frames are dropped so buttons and keys always get their turn
      const t = performance.now(); if (t < (this.rest || 0)) return; this.draw(); const end = performance.now(); this.rest = end + Math.min(40, (end - t) * .4); };
    navigator.mediaDevices.addEventListener('devicechange', () => { if (this.on) this.sync(); this.onchange?.(); });
  }
  size() { const h = this.get().settings.online.height; for (const c of [this.canvas, this.old, this.now]) { c.width = h * 16 / 9; c.height = h; } this.text.clear(); }
  power(on) {
    this.on = on; this.worker.postMessage(on ? this.get().settings.online.fps : 0);
    if (on) { this.audio(); if (!this.track) { this.track = new MediaStreamTrackGenerator({ kind: 'video' }); this.feed = this.track.writable.getWriter(); } this.sync(); this.setFrame(this.frame); if (!this.scene) this.take(this.get().scenes[0]?.id); }
    else { for (const id of [...this.halls.keys()]) this.dropHall(id, true); for (const c of this.cams.values()) c.stop(); this.cams.clear(); for (const i of [...this.inputs.keys()]) this.dropInput(i); this.player?.pause(); this.ctx.fillRect(0, 0, 9999, 9999); }
  }
  take(id) { if (!this.get().scenes.some(s => s.id === id) || id === this.scene) return; const o = this.get().settings.online; this.fadeMs = o.trans === 'cut' ? 1 : o.transMs || 400; this.prev = this.scene; this.scene = id; this.fadeAt = performance.now(); this.onchange?.(); }
  /* cameras and captured screens */
  sync() {
    const want = new Map(); for (const s of this.get().scenes) for (const l of s.layers) if ((l.type === 'camera' || l.type === 'screen') && l.src) want.set(l.type + l.src, l);
    for (const [k, c] of this.cams) if (!want.has(k)) { c.stop(); this.cams.delete(k); }
    for (const [k, l] of want) { const c = this.cams.get(k); if (!c || c.dead) this.openCam(k, l); }
    const ins = this.get().settings.online.inputs; for (const id of [...this.inputs.keys()]) if (!ins.some(i => i.id === id)) this.dropInput(id);
    for (const i of ins) { const x = this.inputs.get(i.id); if (!x || x.dead || x.device !== i.device) this.openInput(i); else this.setInput(i); }
  }
  async openCam(k, l) {
    const v = document.createElement('video'); v.muted = true; const c = { v, dead: false, error: null, stop() { this.gone = true; v.srcObject?.getTracks().forEach(t => t.stop()); v.srcObject = null; } };
    this.cams.set(k, c); const o = this.get().settings.online;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: l.type === 'screen' ? { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: l.src, maxFrameRate: o.fps } } : { deviceId: { exact: l.src }, width: { ideal: o.height * 16 / 9 }, height: { ideal: o.height }, frameRate: { ideal: o.fps } } });
      if (c.gone) { st.getTracks().forEach(t => t.stop()); return; }
      v.srcObject = st; st.getVideoTracks()[0].onended = () => { c.dead = true; c.error = 'Unplugged'; this.onchange?.(); }; await v.play();
    } catch (e) { c.dead = true; c.error = e.name === 'NotReadableError' ? 'In use by another program' : e.name === 'NotFoundError' || e.name === 'OverconstrainedError' ? 'Not connected' : e.message; }
    this.onchange?.();
  }
  /* audio */
  audio() {
    if (this.ac) return; const ac = this.ac = new AudioContext({ sampleRate: 48000, latencyHint: 'playback' });
    this.bus = ac.createGain(); const lim = ac.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.attack.value = .003; lim.release.value = .15; lim.knee.value = 0;
    this.master = ac.createAnalyser(); this.master.fftSize = 1024; this.dest = ac.createMediaStreamDestination(); this.bus.connect(lim).connect(this.master).connect(this.dest);
    const z = ac.createConstantSource(); z.offset.value = 0; this.core = ac.createGain(); this.core.connect(this.bus); z.connect(this.core); z.start(); // keeps the sound track running during silence
    this.mediaGain = ac.createGain(); this.mediaMeter = ac.createAnalyser(); this.mediaMeter.fftSize = 1024; this.mediaGain.connect(this.mediaMeter).connect(this.core); this.setMedia();
    // The second hall gets everything except its own sound, so people there never hear themselves come back late.
    const lim2 = ac.createDynamicsCompressor(); lim2.threshold.value = -3; lim2.ratio.value = 20; lim2.attack.value = .003; lim2.release.value = .15; lim2.knee.value = 0; this.hallDest = ac.createMediaStreamDestination(); this.core.connect(lim2).connect(this.hallDest);
  }
  setMedia() { const m = this.get().settings.online.media; if (this.mediaGain) this.mediaGain.gain.value = m.mute ? 0 : 10 ** (m.db / 20); }
  async openInput(i) {
    this.dropInput(i.id); const x = { device: i.device, dead: false }; this.inputs.set(i.id, x);
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: false, audio: { deviceId: { exact: i.device }, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (this.inputs.get(i.id) !== x) { st.getTracks().forEach(t => t.stop()); return; }
      x.st = st; x.src = this.ac.createMediaStreamSource(st); x.gain = this.ac.createGain(); x.delay = this.ac.createDelay(2); x.meter = this.ac.createAnalyser(); x.meter.fftSize = 1024;
      x.src.connect(x.gain).connect(x.delay).connect(x.meter).connect(this.core); st.getAudioTracks()[0].onended = () => { x.dead = true; x.error = 'Unplugged'; this.onchange?.(); }; this.setInput(i);
    } catch (e) { x.dead = true; x.error = 'Not connected'; }
    this.onchange?.();
  }
  setInput(i) { const x = this.inputs.get(i.id); if (!x?.gain) return; x.gain.gain.value = i.mute ? 0 : 10 ** (i.db / 20); x.delay.delayTime.value = (i.delay || 0) / 1000; }
  dropInput(id) { const x = this.inputs.get(id); if (!x) return; this.inputs.delete(id); x.st?.getTracks().forEach(t => t.stop()); x.meter?.disconnect(); }
  level(m) { if (!m) return -60; const b = this.lv ||= new Float32Array(1024); m.getFloatTimeDomainData(b); let p = 0; for (const s of b) p = Math.max(p, Math.abs(s)); return Math.max(-60, 20 * Math.log10(p || 1e-6)); }
  /* what the operator is showing */
  setFrame(f) {
    const was = this.frame; this.frame = f; if (!this.on) return;
    const key = x => x?.slide?.kind === 'media' && x.slide.media.kind !== 'image' ? x.slide.media.id + '|' + x.liveId : '';
    if (key(f) !== this.playKey) {
      this.playKey = key(f); if (this.player) { this.player.pause(); this.player.removeAttribute('src'); this.player.load(); this.playerNode.disconnect(); this.player = null; }
      if (this.playKey) { const v = this.player = document.createElement('video'); v.loop = !!f.slide.media.loop; v.src = mediaUrl(f.slide.media); this.playerNode = this.ac.createMediaElementSource(v); this.playerNode.connect(this.mediaGain); v.play().catch(() => {}); }
    }
    if (this.player) this.player.muted = f.mode !== 'show';
    if (JSON.stringify([was?.slide, was?.mode]) !== JSON.stringify([f?.slide, f?.mode])) { this.wasFrame = was; this.wordsAt = performance.now(); }
  }
  command(c) { const v = this.player; if (!v) return; if (c.do === 'play') v.play(); if (c.do === 'pause') v.pause(); if (c.do === 'seek') v.currentTime = c.value; }
  srcSize(l) { if (l.type === 'slide') return { w: 1920, h: 1080 }; const e = l.type === 'hall' ? this.back?.v : l.type === 'image' ? this.pic('/media/' + l.src) : this.cams.get(l.type + l.src)?.v, w = e?.videoWidth || e?.naturalWidth; return w ? { w, h: e.videoHeight || e.naturalHeight } : null; }
  /* drawing */
  pic(url) { let i = this.pics.get(url); if (!i) { i = new Image(); i.src = url; this.pics.set(url, i); if (this.pics.size > 30) this.pics.delete(this.pics.keys().next().value); } return i; }
  bgVideo(url) { let v = this.vids.get(url); if (!v) { for (const [k, o] of this.vids) { o.pause(); o.removeAttribute('src'); o.load(); this.vids.delete(k); } v = document.createElement('video'); v.muted = v.loop = true; v.src = url; v.play().catch(() => {}); this.vids.set(url, v); } return v; }
  put(ctx, src, x, y, w, h, fit = 'cover', crop = null) {
    const fw = src.videoWidth || src.naturalWidth || src.width, fh = src.videoHeight || src.naturalHeight || src.height, sx = crop ? crop.l * fw : 0, sy = crop ? crop.t * fh : 0, sw = crop ? fw * (1 - crop.l - crop.r) : fw, sh = crop ? fh * (1 - crop.t - crop.b) : fh; if (!fw || (src.readyState !== undefined && src.readyState < 2)) return false;
    if (fit === 'fill') ctx.drawImage(src, sx, sy, sw, sh, x, y, w, h); // stretched
    else if (fit === 'contain') { const k = Math.min(w / sw, h / sh); ctx.drawImage(src, sx, sy, sw, sh, x + (w - sw * k) / 2, y + (h - sh * k) / 2, sw * k, sh * k); }
    else { const k = Math.max(w / sw, h / sh), cw = w / k, ch = h / k; ctx.drawImage(src, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, x, y, w, h); }
    return true;
  }
  wrap(ctx, text, width) { const out = []; for (const line of text.split('\n')) { let cur = ''; for (const w of line.split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(t).width > width) { out.push(cur); cur = w; } else cur = t; } out.push(cur); } return out; }
  block(key, w, h, paint) { // text is drawn once, then reused for every video frame
    key += `|${w}x${h}`; let c = this.text.get(key); if (!c) { c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); const x = c.getContext('2d'); x.textBaseline = 'alphabetic'; paint(x); this.text.set(key, c); if (this.text.size > 24) this.text.delete(this.text.keys().next().value); } return c;
  }
  paintText(x, texts, t, box, max, shadow) { // box.tags: small text after the last word. box.cap: size of a reference right below, compared with the text
    const gap = 70 * box.k, cw = (box.w - gap * (texts.length - 1)) / texts.length, tags = box.tags || []; let z = max, L, low = 0;
    const set = (q = z) => { x.font = `${t.weight || 600} ${q}px ${FONT(t.font)}`; }, src = texts.map((s, i) => (t.upper ? s.toUpperCase() : s) + (tags[i] ? ' ' + tags[i] : '')), below = () => box.cap ? Math.max(26 * box.k, z * box.cap) * 1.3 : 0;
    for (;; z *= .95) { set(); L = src.map(s => this.wrap(x, s, cw)); if (z < 10 || (Math.max(...L.map(l => l.length)) * z * 1.24 + below() <= box.h && L.every(l => l.every(s => x.measureText(s).width <= cw)))) break; }
    const put = (s, px, py) => { if (t.outline) { x.save(); x.lineJoin = 'round'; x.lineWidth = z * .07; x.strokeStyle = 'rgba(0,6,24,.9)'; x.strokeText(s, px, py); x.restore(); } x.fillText(s, px, py); };
    x.fillStyle = t.color || '#fff'; x.textAlign = t.align || 'center'; if (shadow || t.outline) { x.shadowColor = 'rgba(0,0,0,.7)'; x.shadowBlur = z * .12; x.shadowOffsetY = z * .035; }
    const F = x.measureText('x'), base = (z * 1.24 + F.fontBoundingBoxAscent - F.fontBoundingBoxDescent) / 2, most = Math.max(...L.map(l => l.length)); // the same baseline as the projector
    L.forEach((lines, i) => { const hh = (box.cap ? most : lines.length) * z * 1.24, all = hh + below(), y0 = box.y + (t.valign === 'top' || texts.length > 1 && !box.mid && !box.cap ? 0 : t.valign === 'bottom' ? box.h - all : (box.h - all) / 2), x0 = box.x + i * (cw + gap) + (x.textAlign === 'center' ? cw / 2 : x.textAlign === 'right' ? cw : 0); low = Math.max(low, y0 + hh);
      lines.forEach((s, n) => { const py = y0 + n * z * 1.24 + base, g = tags[i]; if (!g || n < lines.length - 1 || !s.endsWith(g)) return put(s, x0, py);
        const a = s.slice(0, -g.length), al = x.textAlign, wa = x.measureText(a).width; set(z * .8); const wg = x.measureText(g).width, left = al === 'center' ? x0 - (wa + wg) / 2 : al === 'right' ? x0 - wa - wg : x0; x.textAlign = 'left'; put(g, left + wa, py); set(); put(a, left, py); x.textAlign = al; }); });
    return { z, low, put };
  }
  words(ctx, f, x, y, w, h) {
    if (!f || f.mode !== 'show' || !['text', 'timer'].includes(f.slide.kind)) return; const s = f.slide, t = f.theme, k = w / 1920, m = (t.margin ?? 110) * k;
    const main = s.kind === 'timer' ? (s.endAt > Date.now() ? clockText(s.endAt - Date.now()) : s.doneText || '0:00') : s.text, W = wordsOf(s, t), under = t.place === 'under' && s.kind === 'text';
    ctx.drawImage(this.block(JSON.stringify(['full', main, s.text2, W.cap, W.tags, t]), w, h, c => {
      const side = a => a === 'center' ? w / 2 : a === 'right' ? w - m : m;
      if (under) { const ratio = W.cap ? (t.capSize || 34) / (t.size || 84) : 0, r = this.paintText(c, W.texts, t, { x: m, y: m * .75, w: w - 2 * m, h: h - 1.5 * m, k, tags: W.tags, cap: ratio }, (t.size || 84) * k, t.shadow !== false); if (W.cap) { const q = Math.max(26 * k, r.z * ratio); c.font = `${t.weight || 600} ${q}px ${FONT(t.font)}`; c.textAlign = t.capAlign || c.textAlign; const F = c.measureText('x'); r.put(W.cap, side(c.textAlign), r.low + (q * 1.3 + F.fontBoundingBoxAscent - F.fontBoundingBoxDescent) / 2); } return; }
      const cap = W.cap ? (t.capSize || 34) * k : 0, capL = cap ? (c.font = `${t.weight || 600} ${cap}px ${FONT(t.font)}`, this.wrap(c, W.cap, w - 2 * m)) : [], ch = capL.length * cap * 1.3 + (cap ? 22 * k : 0);
      this.paintText(c, [main, ...(s.text2 ? [s.text2] : [])], t, { x: m, y: m * .75, w: w - 2 * m, h: h - 1.5 * m - ch, k, tags: W.tags }, (s.kind === 'timer' ? 330 : t.size || 84) * k, t.shadow !== false);
      if (cap) { c.font = `${t.weight || 600} ${cap}px ${FONT(t.font)}`; c.globalAlpha = .86; if (t.capAlign) c.textAlign = t.capAlign; capL.forEach((l, i) => c.fillText(l, side(c.textAlign), h - m * .75 - (capL.length - 1 - i) * cap * 1.3 - cap * .25)); }
    }), x, y);
  }
  slide(ctx, x, y, w, h) {
    const f = this.frame; ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.fillStyle = f?.bg?.color || '#000'; ctx.fillRect(x, y, w, h);
    if (!f || f.mode === 'black') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); }
    else if (f.mode === 'logo') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); const a = f.logoAt; if (f.logo) a ? this.put(ctx, this.pic('/media/' + f.logo), x + a.x * w, y + a.y * h, a.w * w, a.h * h, 'fill', a.crop) : this.put(ctx, this.pic('/media/' + f.logo), x, y, w, h, 'contain'); }
    else {
      const m = f.slide.kind === 'media' && f.mode === 'show' ? f.slide.media : null;
      if (f.slide.kind === 'live' && f.mode === 'show') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); if (this.back) this.put(ctx, this.back.v, x, y, w, h); }
      else if (m && m.kind !== 'audio') { ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, h); this.put(ctx, m.kind === 'image' ? this.pic(mediaUrl(m)) : this.player || this.pic(''), x + (m.at?.x || 0) * w, y + (m.at?.y || 0) * h, (m.at?.w ?? 1) * w, (m.at?.h ?? 1) * h, m.fit, m.at?.crop); }
      else { const b = f.bg; if (b.kind === 'image') this.put(ctx, this.pic(mediaUrl(b)), x, y, w, h); if (b.kind === 'video') this.put(ctx, this.bgVideo(mediaUrl(b)), x, y, w, h); if (b.dim) { ctx.fillStyle = `rgba(0,0,0,${b.dim})`; ctx.fillRect(x, y, w, h); } this.words(ctx, f, x, y, w, h); }
    }
    ctx.restore();
  }
  lower(ctx, l, x, y, w, h) {
    const p = Math.min(1, (performance.now() - (this.wordsAt || 0)) / 250), one = (f, a) => {
      const s = f?.slide; if (a <= 0 || f?.mode !== 'show' || s?.kind !== 'text' || s.label === 'Pages') return; const bar = l.style !== 'plain', L = l.lang || 'first', two = s.text2 && L === 'both' ? s.text2 : null, main = s.text2 && L === 'second' ? s.text2 : s.text, ref = s.text2 && L !== 'both' && s.refs ? s.refs[L === 'second' ? 1 : 0] : s.ref;
      ctx.globalAlpha *= a; ctx.drawImage(this.block(JSON.stringify(['low', main, two, ref, f.theme.font, l.style]), w, h, c => {
        const pad = h * .1, cap = ref ? h * .15 : 0; if (bar) { c.fillStyle = 'rgba(13,20,36,.88)'; c.fillRect(0, 0, w, h); }
        const t = { font: f.theme.font, weight: f.theme.weight, color: '#fff', align: l.align || 'center', valign: 'middle' };
        this.paintText(c, [two || main.split('\n').length < 3 ? main : main.split('\n').reduce((o, l, i) => o + (i ? i % 2 ? ' / ' : '\n' : '') + l, ''), ...(two ? [two] : [])], t, { x: pad * 2, y: pad, w: w - 4 * pad, h: h - 2 * pad - (cap ? cap * 1.35 : 0), k: w / 1920, mid: 1 }, h * .34, !bar);
        if (cap) { c.font = `600 ${cap}px ${FONT(f.theme.font)}`; c.fillStyle = '#a9c4ff'; c.fillText(ref, c.textAlign === 'center' ? w / 2 : pad * 2, h - pad - cap * .15); }
      }), x, y); ctx.globalAlpha /= a; };
    if (p < 1) one(this.wasFrame, 1 - p); one(this.frame, p || .001);
  }
  compose(ctx, scene, W, H) {
    ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    for (const l of scene?.layers || []) { if (l.hidden) continue; const x = Math.round(l.x * W), y = Math.round(l.y * H), w = Math.round(l.w * W), h = Math.round(l.h * H); if (w < 2 || h < 2) continue; ctx.save();
      if (l.type === 'camera' || l.type === 'screen') { const c = this.cams.get(l.type + l.src); if (!c || !this.put(ctx, c.v, x, y, w, h, l.fit || (l.type === 'screen' ? 'contain' : 'cover'), l.crop)) { ctx.fillStyle = '#131925'; ctx.fillRect(x, y, w, h); } }
      else if (l.type === 'hall') { if (!this.back || !this.put(ctx, this.back.v, x, y, w, h, l.fit || 'cover', l.crop)) { ctx.fillStyle = '#131925'; ctx.fillRect(x, y, w, h); } }
      else if (l.type === 'slide') { const c = l.crop; if (c) { ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); const W1 = Math.round(w / (1 - c.l - c.r)), H1 = Math.round(h / (1 - c.t - c.b)); this.slide(ctx, Math.round(x - c.l * W1), Math.round(y - c.t * H1), W1, H1); } else this.slide(ctx, x, y, w, h); } else if (l.type === 'lower') this.lower(ctx, l, x, y, w, h);
      else if (l.type === 'image' && l.src) this.put(ctx, this.pic('/media/' + l.src), x, y, w, h, l.fit || 'contain', l.crop);
      else if (l.type === 'text' && l.text) ctx.drawImage(this.block(JSON.stringify(['t', l.text, l.style]), w, h, c => { const bar = l.style !== 'plain'; if (bar) { c.fillStyle = 'rgba(13,20,36,.88)'; c.fillRect(0, 0, w, h); } this.paintText(c, [l.text], { align: 'left', valign: 'middle', weight: 650 }, { x: h * .2, y: h * .1, w: w - h * .4, h: h * .8, k: 1 }, h * .6, !bar); }), x, y);
      ctx.restore(); }
  }
  canSee(c) { if (this.beat % 30 === 0 || this.seen?.c !== c) this.seen = { c, ok: c.checkVisibility({ visibilityProperty: true }) && c.offsetWidth > 0 }; return this.seen.ok; }
  draw() {
    if (!this.on) return; const t0 = performance.now(), W = this.canvas.width, H = this.canvas.height, by = id => this.get().scenes.find(s => s.id === id), p = Math.min(1, (t0 - this.fadeAt) / (this.fadeMs || 400));
    try {
      if (p < 1 && this.prev && by(this.prev)) { this.compose(this.octx, by(this.prev), W, H); this.compose(this.nctx, by(this.scene), W, H); this.ctx.globalAlpha = 1; this.ctx.drawImage(this.old, 0, 0); this.ctx.globalAlpha = p; this.ctx.drawImage(this.now, 0, 0); this.ctx.globalAlpha = 1; }
      else this.compose(this.ctx, by(this.scene), W, H);
      this.beat = (this.beat || 0) + 1; const E = this.edit; if (E?.canvas.isConnected && this.beat % (this.cost > 15 ? 4 : 2) === 0 && this.canSee(E.canvas)) { if (E.scene === this.scene && p >= 1) E.ctx.drawImage(this.canvas, 0, 0, E.canvas.width, E.canvas.height); else this.compose(E.ctx, by(E.scene), E.canvas.width, E.canvas.height); } // the scene preview may run slower than what goes online
    } catch (e) { if (!this.warned) { this.warned = true; console.error(e); } }
    this.gateBack();
    // Frames are handed over directly, not taken from what the window paints, so a hidden or minimised window cannot freeze the stream.
    if ((this.halls.size || Object.keys(this.jobs).length) && this.feed.desiredSize > 0) this.feed.write(new VideoFrame(this.canvas, { timestamp: Math.round(t0 * 1000), alpha: 'discard' })).catch(() => {});
    this.cost = (this.cost || 0) * .95 + (performance.now() - t0) * .05; const gap = t0 - (this.last || t0); this.last = t0; if (gap) this.rate = (this.rate || 30) * .97 + (1000 / gap) * .03;
  }
  /* second hall: the same picture and sound, sent straight to another PC on the LAN */
  async hall(m) {
    if (m.type === 'leave') return this.dropHall(m.id);
    const h = this.halls.get(m.id);
    try {
      if (m.type === 'answer' && h) { const k = this.get().settings.online.hallKbps; await h.pc.setRemoteDescription({ type: 'answer', sdp: startAt(m.sdp, k * .6) }); // start sharp instead of climbing from a tiny picture
        this.hallQuality(); for (const i of h.ice.splice(0)) await h.pc.addIceCandidate(i); return; }
      if (m.type === 'ice' && h) { if (h.pc.remoteDescription) await h.pc.addIceCandidate(m.ice).catch(() => {}); else h.ice.push(m.ice); return; }
      if (m.type !== 'join') return;
      if (!this.on) return api.send('rtc', { id: m.id, type: 'wait' });
      if (h) this.dropHall(m.id); if (this.halls.size >= 3) return api.send('rtc', { id: m.id, type: 'full' });
      await this.ac.resume(); this.hallVideo ||= this.track.clone();
      const pc = new RTCPeerConnection(), n = { pc, ice: [], last: null }; this.halls.set(m.id, n); const st = new MediaStream();
      if (this.back && m.send && this.halls.get(this.back.id)?.pc.connectionState !== 'connected') this.dropHall(this.back.id);
      const both = m.send && !this.sender, direction = both ? 'sendrecv' : 'sendonly'; if (both) { this.sender = m.id; pc.ontrack = t => this.gotBack(m.id, t); }
      const v = pc.addTransceiver(this.hallVideo, { direction, streams: [st] }); pc.addTransceiver(this.hallDest.stream.getAudioTracks()[0], { direction, streams: [st] });
      const all = RTCRtpSender.getCapabilities('video').codecs, h264 = all.filter(c => c.mimeType === 'video/H264'); v.setCodecPreferences([...h264, ...all.filter(c => c.mimeType !== 'video/H264')]); // H.264 uses the graphics chip on both PCs
      pc.onicecandidate = e => e.candidate && api.send('rtc', { id: m.id, type: 'ice', ice: e.candidate.toJSON() });
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') this.dropHall(m.id, true); this.onchange?.(); };
      await pc.setLocalDescription(); api.send('rtc', { id: m.id, type: 'offer', sdp: pc.localDescription.sdp, kbps: this.get().settings.online.hallKbps, both });
    } catch (e) { console.error(e); this.dropHall(m.id, true); }
  }
  hallQuality() { const o = this.get().settings.online; for (const { pc } of this.halls.values()) { const s = pc.getSenders().find(s => s.track?.kind === 'video'), p = s?.getParameters(); if (!p?.encodings?.length) continue; p.encodings[0].maxBitrate = o.hallKbps * 1000; p.degradationPreference = 'balanced'; s.setParameters(p).catch(() => {}); } }
  dropHall(id, tell) { const h = this.halls.get(id); if (!h) return; this.halls.delete(id); if (this.sender === id) { this.sender = null; this.loseBack(); } h.pc.onconnectionstatechange = null; h.pc.close(); if (tell) api.send('rtc', { id, type: 'bye' }); if (!this.halls.size && this.hallVideo) { this.hallVideo.stop(); this.hallVideo = null; } this.onchange?.(); }
  /* what the second hall sends back */
  gotBack(id, t) {
    t.receiver.jitterBufferTarget = 200; const b = this.back ||= { id, stream: new MediaStream(), v: document.createElement('video') }; b.stream.addTrack(t.track); b.v.muted = true; b.v.srcObject = b.stream; b.v.play().catch(() => {});
    if (t.track.kind === 'audio') { const ac = this.ac; b.src = ac.createMediaStreamSource(new MediaStream([t.track])); b.gain = ac.createGain(); b.meter = ac.createAnalyser(); b.meter.fftSize = 1024; b.gate = ac.createGain(); b.gate.gain.value = 0; b.room = ac.createMediaStreamDestination(); b.src.connect(b.gain).connect(b.meter); b.gain.connect(b.gate).connect(this.bus); b.gain.connect(b.room); this.setBack(); }
    clearTimeout(this.backT); this.backT = setTimeout(() => { this.onback?.(b.stream); this.linkRoom(); this.onchange?.(); }, 60);
  }
  setBack() { const o = this.get().settings.online.hallIn; if (this.back?.gain) this.back.gain.gain.value = o.mute ? 0 : 10 ** (o.db / 20); }
  gateBack() { // people online hear the second hall only while they can see it, unless the operator chooses otherwise
    const b = this.back; if (!b?.gate) return; const f = this.frame, seen = this.get().scenes.find(s => s.id === this.scene)?.layers.some(l => l.type === 'hall' && !l.hidden) || (f?.slide?.kind === 'live' && f.mode === 'show'), open = seen || !this.get().settings.online.hallIn.follow;
    if (open !== b.open) { b.open = open; b.gate.gain.setTargetAtTime(open ? 1 : 0, this.ac.currentTime, .05); }
  }
  loseBack() { const b = this.back; if (!b) return; this.back = null; clearTimeout(this.backT); b.v.srcObject = null; for (const n of [b.src, b.gain, b.gate]) n?.disconnect(); this.linkRoom(); this.onback?.(null); }
  /* passes the second hall to the projector window, which is a separate process */
  async linkRoom() {
    const b = this.back; if (this.roomPc && this.roomPc.of !== b) { this.roomPc.close(); this.roomPc = null; api.send('room-rtc', { type: 'bye' }); }
    if (!this.wantRoom || !b?.room || this.roomPc || !b.stream.getVideoTracks()[0]) return;
    const pc = this.roomPc = new RTCPeerConnection(); pc.of = b; pc.ice = []; const st = new MediaStream(); const v = pc.addTransceiver(b.stream.getVideoTracks()[0], { direction: 'sendonly', streams: [st] }); pc.addTransceiver(b.room.stream.getAudioTracks()[0], { direction: 'sendonly', streams: [st] });
    const all = RTCRtpSender.getCapabilities('video').codecs, h = all.filter(c => c.mimeType === 'video/H264'); v.setCodecPreferences([...h, ...all.filter(c => !h.includes(c))]);
    pc.onicecandidate = e => e.candidate && api.send('room-rtc', { type: 'ice', ice: e.candidate.toJSON() }); await pc.setLocalDescription(); api.send('room-rtc', { type: 'offer', sdp: pc.localDescription.sdp });
  }
  async roomSignal(m) {
    const pc = this.roomPc; if (m.type === 'hello') { if (pc) { pc.close(); this.roomPc = null; } return this.linkRoom(); } if (!pc) return;
    if (m.type === 'ice') { if (pc.remoteDescription) pc.addIceCandidate(m.ice).catch(() => {}); else pc.ice.push(m.ice); return; }
    if (m.type === 'answer') { await pc.setRemoteDescription({ type: 'answer', sdp: startAt(m.sdp, 8000) }); const s = pc.getSenders()[0], p = s.getParameters(); if (p.encodings?.length) { p.encodings[0].maxBitrate = 15e6; p.degradationPreference = 'maintain-framerate'; s.setParameters(p).catch(() => {}); } for (const i of pc.ice.splice(0)) pc.addIceCandidate(i).catch(() => {}); }
  }
  async hallStats() {
    const out = []; for (const h of this.halls.values()) { if (h.pc.connectionState !== 'connected') continue; let o, r; (await h.pc.getStats()).forEach(s => { if (s.type === 'outbound-rtp' && s.kind === 'video') o = s; if (s.type === 'remote-inbound-rtp' && s.kind === 'video') r = s; }); if (!o) continue;
      const L = h.last, mbps = L ? (o.bytesSent - L.b) * 8 / (o.timestamp - L.t) / 1000 : 0; h.last = { b: o.bytesSent, t: o.timestamp }; out.push({ mbps, loss: r?.fractionLost || 0, rtt: (r?.roundTripTime || 0) * 1000, w: o.frameWidth, h: o.frameHeight, fps: o.framesPerSecond || 0, encoder: o.encoderImplementation }); } return out;
  }
  /* recording and streaming */
  static mime() { return ['video/webm;codecs=h264,opus', 'video/x-matroska;codecs=avc1,opus', 'video/webm;codecs=vp8,opus'].find(m => MediaRecorder.isTypeSupported(m)); }
  async start(job, extra) {
    if (!this.on) throw new Error('Turn on the online picture first.'); await this.ac.resume(); this.stop(job, true);
    const o = this.get().settings.online, mime = Mixer.mime(), st = new MediaStream([this.track.clone(), ...this.dest.stream.getAudioTracks()]);
    const r = await api.call('enc-start', { job, copy: /h264|avc1/.test(mime), fps: o.fps, kbps: o.kbps, folder: o.folder, ...extra });
    const rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: o.kbps * 1000, audioBitsPerSecond: 160000, videoKeyFrameIntervalDuration: 2000 }); let chain = Promise.resolve();
    const j = this.jobs[job] = { rec, st, since: this.jobs[job]?.since || Date.now(), extra, file: r.file, mime, tries: this.jobs[job]?.tries || 0, state: 'on', done: () => chain };
    rec.ondataavailable = e => { if (e.data.size) j.bytes = (j.bytes || 0) + e.data.size; if (e.data.size) chain = chain.then(async () => api.send('enc-data', job, new Uint8Array(await e.data.arrayBuffer()))); }; rec.start(250); this.onchange?.(); return j;
  }
  async stop(job, quiet) {
    const j = this.jobs[job]; if (!j) return; clearTimeout(j.timer); if (quiet) { j.rec.ondataavailable = null; if (j.rec.state !== 'inactive') j.rec.stop(); j.st.getVideoTracks()[0].stop(); return; }
    delete this.jobs[job]; if (j.rec.state !== 'inactive') await new Promise(ok => { j.rec.onstop = ok; j.rec.stop(); }); await j.done(); j.st.getVideoTracks()[0].stop(); await api.call('enc-stop', job); this.onchange?.();
  }
  ended(e) { // the encoder process closed by itself
    const j = this.jobs[e.job]; if (e.state !== 'failed' || !j) return; j.error = e.error;
    if (Date.now() - (j.up || j.since) > 60000) j.tries = 0; j.tries++; j.state = 'retry'; this.stop(e.job, true);
    if (e.job === 'record' && j.tries > 3) { delete this.jobs.record; this.onchange?.(); return; }
    j.timer = setTimeout(() => this.start(e.job, j.extra).then(n => { n.up = Date.now(); n.error = j.error; }).catch(x => { j.error = x.message; this.ended({ job: e.job, state: 'failed', error: x.message }); }), Math.min(15000, 2000 * j.tries)); this.onchange?.();
  }
}
