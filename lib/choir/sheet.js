'use strict';
// Turns clean pages into music shapes: staves, bar lines, note heads, stems, rests.
// Every page is first resized so that the gap between two staff lines is exactly 10 dots.
const S = 10, med = a => { const b = Float64Array.from(a).sort(); return b[b.length >> 1]; }, pct = (a, p) => { const b = Float64Array.from(a).sort(); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };

function staves(inks, W, H, K) { // rows that are dark across the page; a staff is five of them, evenly spaced
  const pr = new Float64Array(H), x0 = Math.round(130 * K), h = new Uint32Array(256);
  for (const ink of inks) for (let y = 0; y < H; y++) { h.fill(0); let n = 0; for (let x = x0; x < W; x += 2) { h[ink[y * W + x]]++; n++; } let c = 0, v = 0; while ((c += h[v]) <= n / 2) v++; pr[y] += v / inks.length; }
  for (let y = 0; y < H; y++) if (y < 30 * K || pr[y] > 200) pr[y] = 0;
  const at = y => { const i = Math.floor(y), f = y - i; return i < 0 || i + 1 >= H ? 0 : pr[i] * (1 - f) + pr[i + 1] * f; }, all = [];
  for (let sp = 2.0 * K; sp < 5.2 * K; sp += .03) for (let y = 30 * K; y + 4 * sp < H - 2; y += .2) { let lo = 1e9, sum = 0, gap = 0; for (let k = 0; k < 5; k++) { const v = at(y + k * sp); lo = Math.min(lo, v); sum += v; } for (let k = -1; k < 5; k++) gap += at(y + (k + .5) * sp); const v = lo * .5 + sum / 5 - .6 * gap / 6 - .3 * Math.max(at(y - sp), at(y + 5 * sp)); if (v > 12) all.push([v, sp, y]); }
  if (!all.length) return null; all.sort((a, b) => b[0] - a[0]);
  const sp = med(all.slice(0, 40).map(a => a[1])), top = []; for (const [v, s, y] of all) { if (v < all[0][0] * .35) break; if (Math.abs(s - sp) < .03 * sp && top.every(t => Math.abs(t - y) > 6 * sp)) top.push(y); }
  return { sp, tops: top.sort((a, b) => a - b) };
}
function unlogo(imgs, W, H, K, bg) { // a see-through logo sits at the same place on every page; take its tint away
  const X = Math.round(125 * K), y0 = Math.round(180 * K), y1 = Math.round(353 * K), hi = new Uint8Array(W * H), v = new Uint8Array(imgs.length);
  for (let y = y0; y < y1; y++) for (let x = 0; x < X; x++) { const i = y * W + x; for (let j = 0; j < imgs.length; j++) v[j] = imgs[j][i]; v.sort(); hi[i] = v[Math.floor((v.length - 1) * .85)]; }
  const a = Math.round(10 * K), b = Math.round(110 * K), ys = []; for (let y = y0; y < y1; y++) { let c = 0; for (let x = a; x < b; x++) if (hi[y * W + x] < bg - 22) c++; if (c / (b - a) > .4) ys.push(y); }
  const runs = []; for (const y of ys) { const r = runs[runs.length - 1]; if (r && y - r[1] <= 14 * K) r[1] = y; else runs.push([y, y]); } runs.sort((p, q) => q[1] - q[0] - p[1] + p[0]); if (!runs.length || runs[0][1] - runs[0][0] < 25 * K) return null;
  let [Y0, Y1] = runs[0]; const xs = []; for (let x = a; x < b; x++) { let c = 0; for (let y = Y0; y <= Y1; y++) if (hi[y * W + x] < bg - 22) c++; if (c / (Y1 - Y0) > .5) xs.push(x); } if (!xs.length) return null;
  const X0 = xs[0] - 1, X1 = xs[xs.length - 1] + 2; // the plain edge of the box tells exactly where it starts and ends
  { const tint = y => { let c = 0, n = 0; for (let x = X1 - Math.round(7 * K); x < X1 - 2 * K; x++) { n++; if (hi[y * W + x] < bg - 22) c++; } return c > n * .8; }; let m = Math.round((Y0 + Y1) / 2); while (m < Y1 && !tint(m)) m++; if (m < Y1) { let u = m, d = m, miss = 0; while (u > y0 && miss < 12 * K) { u--; miss = tint(u) ? 0 : miss + 1; } Y0 = u + miss; miss = 0; while (d < y1 && miss < 12 * K) { d++; miss = tint(d) ? 0 : miss + 1; } Y1 = d - miss; } }
  const box = { x0: X0, x1: X1, y0: Y0, y1: Y1 + 1 }, groups = {};
  imgs.forEach((im, j) => { const q = []; for (let y = Y0; y <= Y1; y += 3) for (let x = X0; x < X1; x += 3) q.push(im[y * W + x]); (groups[Math.round(med(q) / 25)] ||= []).push(j); });
  return { box, fix: inks => { for (const js of Object.values(groups)) for (let y = Y0; y <= Y1; y++) for (let x = X0; x < X1; x++) { const i = y * W + x, q = js.map(j => imgs[j][i]).sort((m, n) => m - n), w = q[Math.floor((q.length - 1) * .8)]; if (w < bg - 5) for (const j of js) inks[j][i] = Math.max(0, Math.min(255, 255 * (w - imgs[j][i]) / Math.max(w * .62, 40))); } } };
}
function resize(src, W, H, f) { // smooth cubic
  const w = Math.round(W * f), h = Math.round(H * f), cub = t => { t = Math.abs(t); return t < 1 ? 1.5 * t * t * t - 2.5 * t * t + 1 : t < 2 ? -.5 * t * t * t + 2.5 * t * t - 4 * t + 2 : 0; };
  const plan = (n, N) => { const o = []; for (let i = 0; i < n; i++) { const c = (i + .5) / f - .5, b = Math.floor(c), r = []; for (let k = -1; k < 3; k++) r.push([Math.max(0, Math.min(N - 1, b + k)), cub(c - b - k)]); o.push(r); } return o; }, px = plan(w, W), py = plan(h, H), t = new Float32Array(w * H), out = new Uint8Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const r = px[x], o = y * W; t[y * w + x] = src[o + r[0][0]] * r[0][1] + src[o + r[1][0]] * r[1][1] + src[o + r[2][0]] * r[2][1] + src[o + r[3][0]] * r[3][1]; }
  for (let y = 0; y < h; y++) { const r = py[y]; for (let x = 0; x < w; x++) { const v = t[r[0][0] * w + x] * r[0][1] + t[r[1][0] * w + x] * r[1][1] + t[r[2][0] * w + x] * r[2][1] + t[r[3][0] * w + x] * r[3][1]; out[y * w + x] = v < 0 ? 0 : v > 255 ? 255 : v; } }
  return { w, h, d: out };
}
function template(kind, line, H = 17) { // note heads as they are printed: filled, half, whole
  const W = kind === 'w' ? 25 : 21, F = 6, a = new Float32Array(W * H), el = (x, y, rx, ry, deg) => { const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), u = (x * c + y * s) / rx, v = (-x * s + y * c) / ry; return u * u + v * v <= 1; };
  for (let y = 0; y < H * F; y++) for (let x = 0; x < W * F; x++) { const X = (x + .5) / F - W / 2, Y = (y + .5) / F - H / 2; let on; if (kind === 'f') on = el(X, Y, 6.4, 4.5, -22); else if (kind === 'h') on = el(X, Y, 6.4, 4.6, -22) && !el(X, Y, 5.6, 2.2, -34); else on = el(X, Y, 8.4, 4.8, 0) && !el(X, Y, 3.8, 3.8, 0); if (line !== undefined && Math.abs(Y - line) < .8 && Math.abs(X) < 9.5) on = true; if (on) a[Math.floor(y / F) * W + Math.floor(x / F)] += 1 / F / F; }
  return prep(blur(a, W, H, 1.05), W, H);
}
function blur(a, W, H, s) { const r = Math.ceil(s * 3), k = []; let z = 0; for (let i = -r; i <= r; i++) { k.push(Math.exp(-i * i / 2 / s / s)); z += k[k.length - 1]; } const t = new Float32Array(W * H), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) if (x + i >= 0 && x + i < W) v += a[y * W + x + i] * k[i + r]; t[y * W + x] = v / z; } for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0; for (let i = -r; i <= r; i++) if (y + i >= 0 && y + i < H) v += t[(y + i) * W + x] * k[i + r]; o[y * W + x] = v / z; } return o; }
function prep(a, W, H) { let m = 0; for (const v of a) m += v; m /= a.length; let n = 0; const d = a.map(v => { const u = v - m; n += u * u; return u; }); n = Math.sqrt(n); return { W, H, d: d.map(v => v / n), cx: W >> 1, cy: H >> 1 }; }
const HEADS = {}, LEDGER = {}, TIGHT = {}, TLEDGER = {}; for (const k of 'fhw') { HEADS[k] = template(k); LEDGER[k] = { 0: template(k, 0), 5: template(k, 5), '-5': template(k, -5) }; TIGHT[k] = template(k, undefined, 11); TLEDGER[k] = { 0: template(k, 0, 11), 5: template(k, 5, 11), '-5': template(k, -5, 11) }; }
class Page { // one page at the working size, with fast sums for comparing shapes
  constructor(g, tops) {
    this.w = g.w; this.h = g.h; this.raw = g.d; this.tops = tops; const d = this.d = Float32Array.from(g.d), x0 = Math.round(g.w * .2), h = new Uint32Array(256);
    for (const t of tops) for (let l = 0; l < 5; l++) for (let y = Math.floor(t + l * S - 1.3); y <= Math.ceil(t + l * S + 1.3); y++) { if (y < 0 || y >= g.h) continue; h.fill(0); let n = 0; for (let x = x0; x < g.w; x += 2) { h[g.d[y * g.w + x]]++; n++; } let c = 0, m = 0; while ((c += h[m]) <= n / 2) m++; if (m > 12) for (let x = 0; x < g.w; x++) { const i = y * g.w + x; d[i] = Math.max(0, Math.min(255, (d[i] - m) / (1 - m / 255 * .75))); } }
  }
  sums(on) { if (!on) { this.A = this.B = null; return; } const g = this, d = this.d;
    const A = this.A = new Float64Array((g.w + 1) * (g.h + 1)), B = this.B = new Float64Array((g.w + 1) * (g.h + 1)), w1 = g.w + 1; for (let y = 0; y < g.h; y++) { let a = 0, b = 0; for (let x = 0; x < g.w; x++) { const v = d[y * g.w + x]; a += v; b += v * v; A[(y + 1) * w1 + x + 1] = A[y * w1 + x + 1] + a; B[(y + 1) * w1 + x + 1] = B[y * w1 + x + 1] + b; } }
  }
  box(M, x0, y0, x1, y1) { const w = this.w + 1; return M[y1 * w + x1] - M[y0 * w + x1] - M[y1 * w + x0] + M[y0 * w + x0]; }
  match(t, cx, cy) { const x0 = cx - t.cx, y0 = cy - t.cy; if (x0 < 0 || y0 < 0 || x0 + t.W > this.w || y0 + t.H > this.h) return 0; const n = t.W * t.H, s = this.box(this.A, x0, y0, x0 + t.W, y0 + t.H), q = this.box(this.B, x0, y0, x0 + t.W, y0 + t.H), sd = q - s * s / n; if (sd < n * 200) return 0; let v = 0; const d = this.d, T = t.d; for (let y = 0, k = 0; y < t.H; y++) { let i = (y0 + y) * this.w + x0; for (let x = 0; x < t.W; x++) v += d[i++] * T[k++]; } return v / Math.sqrt(sd); }
}
const LOW = -9, HIGH = 18;
function heads(pg, left, voices = []) {
  pg.sums(true);
  const out = [], n = pg.tops.length;
  pg.tops.forEach((t, s) => {
    const up = s ? (t - pg.tops[s - 1] - 40) / 2 : 60, dn = s < n - 1 ? (pg.tops[s + 1] - t - 40) / 2 : 80, lo = Math.max(LOW, -Math.floor(up / 5) - 1), hi = Math.min(HIGH, 8 + Math.floor(dn / 5) + 1), C = [];
    for (let q = lo; q <= hi; q++) for (const k of ['f', 'h', 'w']) {
      const off = q < -1 || q > 9, lk = q % 2 === 0 ? 0 : q < 0 ? 5 : -5, T = off ? LEDGER[k][lk] : HEADS[k], N = voices.includes(s) ? null : off ? TLEDGER[k][lk] : TIGHT[k], y = Math.round(t + q * 5); if (y - 8 < 0 || y + 9 >= pg.h) continue; const r = new Float32Array(pg.w);
      for (let x = left; x < pg.w - 12; x++) { const a = pg.box(pg.A, x - 5, y - 4, x + 6, y + 5) / 99; if (a < 70) continue; r[x] = Math.max(pg.match(T, x, y), pg.match(T, x, y - 1), pg.match(T, x, y + 1)); if (N) r[x] = Math.max(r[x], Math.max(pg.match(N, x, y), pg.match(N, x, y - 1), pg.match(N, x, y + 1))); }
      for (let x = left + 1; x < pg.w - 13; x++) if (r[x] > .6 && r[x] >= r[x - 1] && r[x] > r[x + 1]) { const a = r[x - 1], b = r[x], c = r[x + 1]; C.push({ s, q, k, v: b, x: x + (a - c) / (2 * (a - 2 * b + c) || 1) * .99 }); }
    }
    // the same shape at every height is a line, not a pile of notes
    for (let i = C.length - 1; i >= 0; i--) if (new Set(C.filter(o => Math.abs(o.x - C[i].x) < 3).map(o => o.q)).size >= 9) if (Math.max(...C.filter(o => Math.abs(o.x - C[i].x) < 3).map(o => o.v)) < .88) C[i].line = true;
    for (let i = C.length - 1; i >= 0; i--) if (C[i].line) C.splice(i, 1);
    C.sort((a, b) => b.v - a.v); const keep = []; for (const c of C) if (keep.every(k => !(Math.abs(c.x - k.x) < (c.q === k.q || voices.includes(s) ? 12.5 : 9) && Math.abs(c.q - k.q) < 2))) keep.push(c); out.push(...keep);
  });
  pg.sums(false); return out;
}
function stem(pg, h) { // the longest straight line that leaves the head: +up, -down
  const y = pg.tops[h.s] + h.q * 5, T = pg.thin || 70, look = faint => { let best = { v: 0, dir: 0, x: 0, len: 0 };
    for (const [sx, d] of [[6.2, -1], [-6.2, 1], [6.2, 1], [-6.2, -1]]) for (let o = -2; o <= 2; o++) {
      const c = Math.round(h.x + sx) + o; if (c < 6 || c > pg.w - 7) continue; let on = 0, n = 0, side = 0, len = 0, miss = 0;
      for (let k = 5; k < 75; k++) { const r = Math.round(y + d * k); if (r < 0 || r >= pg.h) break; const i = r * pg.w + c, v = pg.raw[i], a = pg.raw[i - 4], b = pg.raw[i + 4], e = Math.max(a, b), yes = faint ? v + pg.raw[i - 1] + pg.raw[i + 1] - 3 * (k < 30 ? Math.min(a, b) : e) > 24 : v > T;
        if (k < 30) { n++; if (yes) { on++; if (faint ? v > e + 5 : e < v * .75) side++; } } if (yes) { len = k; miss = 0; } else if (k > 9 && ++miss > 3) break; }
      if (n < 15) continue; const v = on / n * (side / n > .35 ? 1 : .6); if (v > best.v + .01 || (v > best.v - .01 && len > best.len)) best = { v, dir: -d, x: c, len };
    } return best; };
  const a = look(false); if (a.v > .8 || h.v < .8) return a; const b = look(true); return b.v > a.v && b.v > .72 ? { ...b, faint: true } : a;
}
function ledgers(pg, h) { // a note outside the staff needs its short lines
  const T = (pg.thin || 70) * .6, t = pg.tops[h.s], L = []; for (let q = -2; q >= h.q; q -= 2) L.push(q); for (let q = 10; q <= h.q; q += 2) L.push(q); if (!L.length) return true; let ok = 0;
  for (const q of L) { const y = Math.round(t + q * 5); let a = 0, b = 0; for (let e = -1; e <= 1; e++) { const r = y + e; if (r < 0 || r >= pg.h) continue; for (let o = 8; o < 11; o++) { a = Math.max(a, pg.raw[r * pg.w + Math.round(h.x - o)]); b = Math.max(b, pg.raw[r * pg.w + Math.round(h.x + o)]); } } if (a > T && b > T) ok++; } return ok >= L.length * .5;
}
const CORE = [[-3, 1], [-2, 1], [-1, 1], [0, 2], [1, -2], [2, -1], [3, -1], [-2, 2], [2, -2], [0, -2], [-1, 2], [1, -3]];
function hollow(pg, h) { // is there a hole in the head? (filled heads are nearly black inside)
  const y = pg.tops[h.s] + h.q * 5; let best = 255; for (const dx of [-1, 0, 1]) { let a = 0; for (const [u, v] of CORE) a += pg.raw[Math.round(y + v) * pg.w + Math.round(h.x + dx + u)] || 0; best = Math.min(best, a / CORE.length); } return best < (h.q < -1 || h.q > 9 ? 214 : 190);
}
function thinInk(pg, hs) { // how dark a thin line is in this video: blurry videos print stems pale
  const a = []; for (const h of hs) { if (h.v < .88 || h.k !== 'f') continue; const y = pg.tops[h.s] + h.q * 5; let b = 0; for (const [sx, d] of [[6.2, -1], [-6.2, 1]]) for (let o = -2; o <= 2; o++) { const c = Math.round(h.x + sx) + o, q = []; for (let k = 8; k < 26; k++) { const r = Math.round(y + d * k), i = r * pg.w + c; if (r >= 0 && r < pg.h) q.push(Math.max(0, pg.raw[i] - .5 * (pg.raw[i - 5] + pg.raw[i + 5]))); } if (q.length > 9) b = Math.max(b, pct(q, .3)); } a.push(b); }
  return a;
}
function barlines(pg, voices, left) { // straight ink through every voice staff
  const s = new Float32Array(pg.w).fill(255); for (const v of voices) { const t = pg.tops[v]; for (let x = left; x < pg.w; x++) { const q = []; for (let y = Math.round(t); y <= Math.round(t + 40); y++) q.push(pg.raw[y * pg.w + x]); s[x] = Math.min(s[x], pct(q, .1)); } }
  const xs = []; for (let x = left + 1; x < pg.w - 4; x++) { const v = s[x - 1] + s[x] + s[x + 1]; if (v > 130 && v >= s[x - 2] + s[x - 1] + s[x] && v > s[x] + s[x + 1] + s[x + 2]) { const p = xs[xs.length - 1]; if (p && x - p.x <= 9) { p.double = true; p.x = x; } else xs.push({ x, v }); } }
  return xs;
}
function readSheet({ W, H, K, pages }) {
  const imgs = pages.map(p => p.img), q = []; for (const im of imgs) for (let i = 0; i < im.length; i += 97) q.push(im[i]); const bg = pct(q, .9), inks = imgs.map(im => { const o = new Uint8Array(im.length); for (let i = 0; i < o.length; i++) o[i] = Math.max(0, 255 * (bg - im[i]) / bg); return o; });
  const st = staves(inks, W, H, K); if (!st || st.tops.length < 1) return null; const logo = unlogo(imgs, W, H, K, bg); logo?.fix(inks);
  const f = S / st.sp, tops = st.tops.map(t => (t + .5) * f - .5), left = Math.round(20 * K * f);
  return { f, sp: st.sp, tops, left, logo: logo && logo.box, pages: inks.map((ink, i) => { const g = resize(ink, W, H, f), d = new Uint8Array(g.w * (g.h + 14)); d.set(g.d); const pg = new Page({ w: g.w, h: g.h + 14, d }, tops); pg.from = pages[i].from; pg.to = pages[i].to; return pg; }) };
}
module.exports = { blur, readSheet, hollow, ledgers, thinInk, heads, stem, barlines, Page, prep, S, med, pct };
