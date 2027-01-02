'use strict';
// Finds the still pages of a scrolling sheet-music video and makes one clean picture of each,
// without the moving bar, pop-ups or the logo. It also follows the bar, which gives the timing.
const { frames } = require('./video');
async function readPages(bin, file, info, { progress = () => {}, signal } = {}) {
  // pass 1, small: when does the page turn, and where is the bar?
  const w = 640, h = Math.round(640 * info.height / info.width / 2) * 2, fps = info.fps, y0 = Math.round(h * .122), y1 = Math.round(h * .728), rows = [];
  for (let y = y0; y < y1; y += 2) rows.push(y);
  const cw = w - 100, every = Math.max(1, Math.round(fps / 10)), ring = [], where = [], change = [], light = [], bar = [], hist = new Uint16Array(64), total = Math.max(1, info.duration * fps);
  await frames(bin, file, { w, h, vf: 'format=gbrp,extractplanes=r', signal }, (f, n) => {
    // bar: a column where most of the white paper has turned light blue
    const col = new Float32Array(w), half = rows.length >> 1;
    for (let x = 0; x < w; x++) { hist.fill(0); for (const y of rows) hist[f[y * w + x] >> 2]++; let c = 0, k = 0; while ((c += hist[k]) <= half) k++; col[x] = k * 4 + 2; }
    const s = Float32Array.from(col).sort(), white = s[w >> 1]; let run = 0, best = 0, bx = -1; const cl = x => x < 0 || x >= w ? 0 : Math.max(0, Math.min(80, white - col[x]));
    for (let x = -4; x < w + 4; x++) { run += cl(x + 4) - cl(x - 5); if (run > best) { best = run; bx = x; } }
    if (best / 9 > 20 && white > 200) { let a = 0, b = 0; for (let x = bx - 8; x <= bx + 8; x++) { let m = 0; for (let q = -4; q <= 4; q++) m += cl(x + q); a += m; b += m * x; } bar.push([n / fps, b / a]); }
    if (n % every) return;
    const m = new Uint8Array(rows.length * cw); let k = 0, lum = 0; for (const y of rows) for (let x = 100; x < w; x++) { const v = f[y * w + x]; lum += v; m[k++] = v < 120 ? 1 : 0; }
    light.push(lum / k); where.push(bar.length && bar[bar.length - 1][0] > n / fps - .5 ? bar[bar.length - 1][1] : null); ring.push(m); if (ring.length > 3) ring.shift();
    if (ring.length < 3) change.push(0); else { const p = ring[0]; let c = 0; for (let x = 0; x < cw; x++) { let d = 0; for (let r = 0; r < rows.length; r++) d += m[r * cw + x] ^ p[r * cw + x]; if (d > 1) c++; } change.push(c / cw); }
    if (n % 300 === 0) progress(Math.min(.5, n / total * .5));
  });
  const back = k => { const a = where[k - 2] ?? where[k - 3], b = where[k] ?? where[k + 1]; return a != null && b != null && a - b > w * .3; }; // the bar starts again at the left
  const step = every / fps, runs = []; let s = 0;
  for (let k = 2; k <= change.length; k++) if (k === change.length || change[k] > .25 || (change[k] > .03 && back(k))) { if (k - s > 12) runs.push([s, k]); s = k + 1; }
  const list = runs.filter(([a, b]) => { const q = light.slice(a, b).sort((x, y) => x - y); return q[q.length >> 1] > 205; }).map(([a, b]) => ({ from: a * step, to: b * step }));
  if (!list.length) return { pages: [], bar: [] };
  // pass 2, full size: the typical value of every dot while the page stands still
  const W = info.width, H = info.height, N = W * H, K = H / 360, pick = 4; let at = 0, got = [];
  const px0 = Math.round(W * .62), py0 = Math.round(H * .79), py1 = Math.round(H * .98);
  const finish = () => {
    const pg = list[at]; if (got.length > 60) { const t = got.length / 60; got = Array.from({ length: 60 }, (_, i) => got[Math.floor(i * t)]); }
    const u = got.map(g => g.sat).sort((a, b) => a - b), lo = u[Math.floor(u.length * .2)] || 0; let use = got.filter(g => g.sat <= lo + 60 * K * K); if (use.length < 5) use = got;
    const out = new Uint8Array(N), n = use.length, q = Math.min(n - 1, Math.floor(n * .6)), v = new Uint8Array(n); for (let i = 0; i < N; i++) { for (let j = 0; j < n; j++) v[j] = use[j].g[i]; v.sort(); out[i] = v[q]; }
    pg.img = out; got = [];
  };
  await frames(bin, file, { w: W, h: H, fps: pick, channels: 3, signal }, (f, n) => {
    const t = (n + .5) / pick; while (at < list.length && t > list[at].to - .12) { if (got.length) finish(); else list[at].img = null; at++; }
    if (at >= list.length || t < list[at].from + .3) return;
    const g = new Uint8Array(N); for (let i = 0, j = 0; i < N; i++, j += 3) { const a = f[j], b = f[j + 1], c = f[j + 2]; g[i] = a < b ? (a < c ? a : c) : b < c ? b : c; }
    let sat = 0; for (let y = py0; y < py1; y++) for (let x = px0; x < W; x++) { const j = (y * W + x) * 3, a = f[j], b = f[j + 1], c = f[j + 2]; if (Math.max(a, b, c) - Math.min(a, b, c) > 70) sat++; }
    got.push({ g, sat }); if (n % 20 === 0) progress(.5 + .5 * n / (info.duration * pick));
  });
  if (at < list.length && got.length) finish();
  return { W, H, K, pages: list.filter(p => p.img), bar: bar.map(([t, x]) => [t, x * W / w]) };
}
module.exports = { readPages };
