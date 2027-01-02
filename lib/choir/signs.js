'use strict';
// Sharps, flats and naturals, the key at the start of a line, and the clefs.
const { prep, blur } = require('./sheet');
function draw(kind) { const W = 15, H = 39, F = 6, a = new Float32Array(W * H), bar = (X, Y, y, w, t) => Math.abs(X) < w && Math.abs(Y - y + X * .28) < t; // 10 dots between lines, the sign sits in the middle
  for (let j = 0; j < H * F; j++) for (let i = 0; i < W * F; i++) { const X = (i + .5) / F - W / 2, Y = (j + .5) / F - H / 2; let on = false;
    if (kind === '#') on = (Math.abs(X + 2.1) < .65 && Y > -12.5 && Y < 14) || (Math.abs(X - 2.1) < .65 && Y > -14 && Y < 12.5) || bar(X, Y, -4.9, 4.9, 1.6) || bar(X, Y, 4.9, 4.9, 1.6);
    if (kind === 'n') on = (Math.abs(X + 2.9) < .65 && Y > -14 && Y < 7) || (Math.abs(X - 2.9) < .65 && Y > -7 && Y < 14) || bar(X, Y, -4.9, 3.5, 1.6) || bar(X, Y, 4.9, 3.5, 1.6);
    if (kind === 'b') { const r = Math.hypot((X + .6) / 4.6, (Y - .6) / 5.6), q = Math.hypot((X + .9) / 2.5, (Y - .4) / 4.1); on = (Math.abs(X + 3.6) < .65 && Y > -17 && Y < 6.2) || (X > -3.6 && r < 1 && q > 1 && Y > -4.6 && Y < 6.2 - (X + 3.6) * .7 + 1.2); }
    if (on) a[Math.floor(j / F) * W + Math.floor(i / F)] += 1 / F / F; } return prep(blur(a, W, H, .9), W, H); }
const SIGNS = { '#': draw('#'), b: draw('b'), n: draw('n') };
function best(pg, x0, x1, y) { let r = { v: 0 }; for (let x = Math.round(x0); x <= x1; x++) for (let e = -1; e <= 1; e++) for (const k of ['#', 'b', 'n']) { const v = pg.match(SIGNS[k], x, Math.round(y) + e); if (v > r.v) r = { v, k, x }; } return r; }
const KEY = { '#': [0, 3, -1, 2, 5, 1, 4], b: [4, 1, 5, 2, 6, 3, 7] };
function clefs(sheet) { // a treble clef is one tall shape that hangs out above and below the staff; a bass clef stays inside
  return sheet.tops.map(t => { const votes = [0, 0]; for (const pg of sheet.pages.slice(0, 6)) { const X0 = 4, X1 = Math.round(pg.w * .1), y0 = Math.round(t - 30), H = 110, W = X1 - X0, seen = new Uint8Array(W * H), at = (x, y) => (pg.d[(y0 + y) * pg.w + X0 + x] || 0) > 46; let g = false, f = false;
    for (let s = 0; s < W * H; s++) { if (seen[s] || !at(s % W, (s / W) | 0)) continue; const st = [s]; seen[s] = 1; let a = 1e9, b = 0, c = 1e9, d = 0, n = 0; while (st.length) { const q = st.pop(), x = q % W, y = (q / W) | 0; n++; a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); for (let j = -2; j <= 2; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H && !seen[Y * W + X] && at(X, Y)) { seen[Y * W + X] = 1; st.push(Y * W + X); } } }
      const w = b - a + 1, h = d - c + 1, top = c - 30, bot = d - 30; if (w > 14 && w < 46 && h > 52 && h < 92 && top < 0 && bot > 42 && n > 260) g = true; if (w > 12 && w < 40 && h > 22 && h < 42 && top > -6 && top < 8 && bot < 40 && n > 150) f = true; }
    if (g) votes[0]++; else if (f) votes[1]++; } return { lo: votes[0], hi: votes[1] }; }); }
function keyAt(pg, s, x0, x1, clef) { const t = pg.tops[s], add = clef === 'F' ? 2 : 0; let top = 0; for (const k of ['#', 'b']) { let x = x0, n = 0; while (n < 7) { let b = { v: 0 }; for (let i = Math.round(x); i < (n ? x + 16 : x1); i++) { const v = pg.match(SIGNS[k], i, Math.round(t + (KEY[k][n] + add) * 5)); if (v > b.v) b = { v, x: i }; } if (b.v < .56) break; x = b.x + 5; n++; } if (n > Math.abs(top)) top = k === '#' ? n : -n; } return top; }
function findKeys(sheet, arr, bars, clef) { // a key stands at the start of the page or right after a bar line
  const keys = [], n = sheet.tops.length; sheet.pages.forEach((pg, i) => { pg.sums(true); const at = [{ x: Math.round(pg.w * .02), to: Math.max(150, (arr[i].first || 110) + 8), bar: null }, ...bars[i].map(b => ({ x: b.x + 4, to: b.x + 46, bar: b }))];
    for (const a of at) { const votes = new Map(); for (let s = 0; s < n; s++) { const k = keyAt(pg, s, a.x, a.to, clef[s]); votes.set(k, (votes.get(k) || 0) + 1); } const [k, c] = [...votes].sort((x, y) => y[1] - x[1])[0]; if (k && c >= Math.max(1, n * .62)) keys.push({ page: i, x: a.x, to: a.x + 12 + 11 * Math.abs(k), key: k, c, start: !a.bar }); } pg.sums(false); }); return keys;
}
function clefOf(sheet, voices) { const n = sheet.tops.length; return clefs(sheet).map((c, i) => { const v = voices?.find(z => z.staff === i), usual = v ? (v.group === 'm' ? 'F' : 'G') : i === n - 1 && n > 1 ? 'F' : 'G'; return c.lo > c.hi ? 'G' : c.hi > c.lo ? 'F' : usual; }); }
function signs(sheet, music, voices) {
  const out = { clef: clefOf(sheet, voices), keys: music.keys, n: 0 };
  sheet.pages.forEach((pg, i) => { pg.sums(true);
    for (const [s, part] of music.parts.entries()) for (const m of part) for (const v of m) for (const e of v) if (e.page === i) e.acc = e.qs.map((q, k) => { const y = pg.tops[s] + q * 5, r = best(pg, e.x - 32, e.x - 12, y); void k; if (r.v < .66) return null; if (music.found[i].notes.some(o => o.s === s && Math.abs(o.x - r.x) < 11 && o.qs.some(z => Math.abs(z - q) < 7))) return null;  out.n++; return r.k; });
    pg.sums(false); });
  return out;
}
module.exports = { signs, findKeys, clefOf };
