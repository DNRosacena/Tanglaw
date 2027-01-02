'use strict';
// Draws one moment of a lyrics video. The preview and the finished video both use this, so they always look the same.
const ChoirDraw = (() => {
  const W = 1920, H = 1080, SECOND = { m: '#a5d8ff', w: '#ffb0d3', a: '#e9e3ff' }, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = v => { v = clamp(v); return v * v * (3 - 2 * v); };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const pictures = new Map();
  async function picture(src) { // darkened so that white words are always easy to read
    if (pictures.has(src)) return pictures.get(src); const im = new Image(); im.src = src; await im.decode(); const c = canvas(2304, 1296), x = c.getContext('2d'), z = Math.max(2304 / im.naturalWidth, 1296 / im.naturalHeight), w = im.naturalWidth * z, h = im.naturalHeight * z; x.imageSmoothingQuality = 'high'; x.drawImage(im, (2304 - w) / 2, (1296 - h) / 2, w, h);
    const s = canvas(96, 54), y = s.getContext('2d', { willReadFrequently: true }); y.drawImage(c, 0, 0, 96, 54); const d = y.getImageData(0, 12, 96, 30).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]; m /= d.length / 4; x.fillStyle = `rgba(0,0,0,${1 - clamp(62 / m, .3, .85)})`; x.fillRect(0, 0, 2304, 1296); pictures.set(src, c); return c;
  }
  let shade = null; function vignette() { if (shade) return shade; const c = shade = canvas(W, H), x = c.getContext('2d'), s = canvas(192, 108), y = s.getContext('2d'), d = y.createImageData(192, 108); for (let j = 0; j < 108; j++) for (let i = 0; i < 192; i++) { const X = i * 10 + 5, Y = j * 10 + 5, r = Math.hypot((X - W / 2) / (W * .62), (Y - H / 2) / (H * .72)), v = (1 - .34 * clamp(r - .35)) * (1 - .16 * Math.exp(-(((Y - H / 2) / 300) ** 2))); d.data[(j * 192 + i) * 4 + 3] = Math.round(255 * (1 - v)); } y.putImageData(d, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, W, H); return c; }
  function label(lines, font, lead, color, space = 0) { // text with a soft shadow, ready to be laid on the picture
    const m = canvas(8, 8).getContext('2d'); m.font = font; m.letterSpacing = space + 'px'; const w = Math.max(1, ...lines.map(l => m.measureText(l).width)), z = Math.min(1, 1740 / w), h = lines.length * lead, pad = 70, c = canvas(Math.ceil(w * z) + 2 * pad, Math.ceil(h * z) + 2 * pad), x = c.getContext('2d');
    x.translate(pad, pad); x.scale(z, z); x.font = font; x.letterSpacing = space + 'px'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; const go = () => lines.forEach((l, i) => x.fillText(l, w / 2, (i + .5) * lead));
    x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 50; go(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 10; x.shadowOffsetY = 3; go(); return { c, w: c.width, h: c.height, text: h * z, pad };
  }
  const lay = (x, L, cx, cy, o) => { if (o <= 0) return; x.globalAlpha = o; x.drawImage(L.c, Math.round(cx - L.w / 2), Math.round(cy - L.h / 2)); x.globalAlpha = 1; };

  function timing(p) { // when each slide comes and goes
    const S = p.slides.filter(s => typeof s.start === 'number' && (s.text.trim() || s.second?.length)).sort((a, b) => a.start - b.start), beat = clamp(p.beat || 1, .5, 1.1); let gone = 0;
    return S.map((s, i) => { const prev = S[i - 1], next = S[i + 1], wait = s.start - (prev ? prev.end : 0), long = wait > 3.4, end = Math.max(s.start + .8, Math.min(s.end ?? s.start + 8, next ? next.start + 2 : p.duration)), show = Math.max(gone, s.start - (long ? Math.max(3.3, 3 * beat + .3) : .9)), hide = next ? (next.start - .9 - end < 1.7 ? Math.max(show + .5, Math.min(next.start - .5, Math.max(end - .15, next.start - .9))) : end + .5) : Math.min(p.duration - .5, end + .6); gone = hide; return { s, show, hide, dots: long && p.dots !== false ? 3 : 0, beat, second: (s.second || []).filter(q => q.text.trim()).map(q => ({ ...q, show: Math.max(show, (q.t ?? s.start) - .9), dim: !!q.answer })) }; });
  }
  function scenes(p, T, names) { // a new landscape at each long rest, and at least once in a while
    const pick = p.look.background, one = pick && pick !== 'many'; if (one) return [{ t: 0, src: pick, d: 1 }]; const list = names, o = [{ t: 0, d: 1 }]; T.forEach((a, i) => { const b = T[i - 1]; if (!b) return; const rest = a.show - b.hide, since = a.show - o[o.length - 1].t; if ((rest > 1.5 && since > 24) || since > 44) o.push({ t: Math.max(b.hide, a.show - .6), d: o.length % 2 ? -1 : 1 }); }); let k = (p.look.first || 0) % list.length; return o.map(s => ({ ...s, src: `bg/${list[k++ % list.length]}.jpg` }));
  }
  async function prepare(p, names) {
    await Promise.all([document.fonts.load('600 90px Montserrat'), document.fonts.load('600 168px Lora')]); const T = timing(p), B = scenes(p, T, names); for (const b of B) b.c = b.src === 'plain' ? null : await picture(b.src).catch(() => null);
    for (const t of T) { const lines = t.s.text.split('\n').map(l => l.trim()).filter(Boolean); t.L = lines.length ? label(lines, '600 90px Montserrat', 122, '#fff', -.45) : null; let y = H / 2 + (t.L ? t.L.text / 2 + 30 : 0); for (const q of t.second) { q.L = label([q.text.trim()], '600 60px Montserrat', 78, SECOND[q.k] || SECOND.m); q.y = y + q.L.text / 2; y += q.L.text + 6; } }
    const first = T.length ? T[0].show : p.duration, credits = (p.credits || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 4), title = p.title?.trim() && first > 2.2 ? { a: .5, b: Math.min(16.5, first - .2), L: label([p.title.trim()], '600 168px Lora', 180, '#fff', -3.4), C: credits.length ? label(credits, '500 42px Montserrat', 62, 'rgba(255,255,255,.92)') : null } : null;
    return { p, T, B, title, duration: p.duration };
  }
  function scene(x, b, next, t, o, D) { if (o <= 0) return; x.globalAlpha = o; if (!b.c) { x.fillStyle = '#0d1420'; x.fillRect(0, 0, W, H); } else { const e = next ? next.t : D; let u = (t - b.t + 1) / (e - b.t + 3); if (b.d < 0) u = 1 - u; const z = (W / 2304) * (1 + .09 * u) * 1.005, w = 2304 * z, h = 1296 * z; x.imageSmoothingQuality = 'high'; x.drawImage(b.c, W / 2 - w / 2, H / 2 - h / 2, w, h); } x.globalAlpha = 1; }
  function draw(x, V, t) {
    x.setTransform(x.canvas.width / W, 0, 0, x.canvas.height / H, 0, 0); let k = V.B.length - 1; while (k > 0 && V.B[k].t > t) k--; if (k && t - V.B[k].t < 1.6) { scene(x, V.B[k - 1], V.B[k], t, 1, V.duration); scene(x, V.B[k], V.B[k + 1], t, ease((t - V.B[k].t) / 1.6), V.duration); } else scene(x, V.B[k], V.B[k + 1], t, 1, V.duration); x.drawImage(vignette(), 0, 0);
    if (V.title) { const o = Math.min(ease((t - V.title.a) / 1), ease((V.title.b - t) / .9)), y = V.title.C ? H / 2 - 62 : H / 2; lay(x, V.title.L, W / 2, y, o); if (V.title.C) lay(x, V.title.C, W / 2, y + 118 + V.title.C.text / 2, o); }
    for (const a of V.T) { if (t < a.show - .1 || t > a.hide + .4) continue; const o = Math.min(ease((t - a.show) / .4), ease((a.hide + .28 - t) / .32)), dim = Math.max(0, ...a.second.map(q => q.dim ? ease((t - q.show) / .45) : 0)); if (a.L) lay(x, a.L, W / 2, H / 2, o * (1 - .45 * dim)); for (const q of a.second) lay(x, q.L, W / 2, q.y, o * ease((t - q.show) / .45));
      if (a.dots && t < a.s.start + .3) { const q = Math.min(ease((t - a.show) / .4), ease((a.s.start + .25 - t) / .25)), side = a.second.length ? -1 : 1, y = H / 2 + side * ((a.L ? a.L.text / 2 : 0) + 64); for (let d = 0; d < 3; d++) { x.globalAlpha = clamp(q * (.25 + .75 * ease((t - (a.s.start - (3 - d) * a.beat)) / .16))); x.fillStyle = '#fff'; x.beginPath(); x.arc(W / 2 + (d - 1) * 54, y, 9, 0, 7); x.fill(); } x.globalAlpha = 1; } }
    const f = ease(t / 1.2) * ease((V.duration - .3 - t) / 2.6); if (f < 1) { x.globalAlpha = 1 - f; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
  }
  return { W, H, SECOND, timing, prepare, draw };
})();
