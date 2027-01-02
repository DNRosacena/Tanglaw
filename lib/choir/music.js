'use strict';
// Gives every note its place in the bar and its length.
// The moving bar says roughly when a note is played; its shape says how long it can be; the bar has to add up.
const { findKeys, clefOf } = require('./signs');
const { heads, hollow, ledgers, thinInk, stem, barlines, med } = require('./sheet');
const GAP = .6, G = 12, FINE = [0, 3, 4, 6, 8, 9]; // places inside one beat, in twelfths
const ALL = [[48, 'w'], [36, 'h.'], [24, 'h'], [18, 'q.'], [12, 'q'], [9, 'e.'], [6, 'e'], [3, 's'], [8, 'qt'], [4, 'et']];

function arrivals(read, sheet) { // for each page: when the bar reaches a place
  return sheet.pages.map((pg, i) => {
    const b = read.bar.filter(([t]) => t > pg.from - .25 && t < (sheet.pages[i + 1] ? sheet.pages[i + 1].from : pg.to + .1)).map(([t, x]) => [t, x * sheet.f]), out = [];
    // the bar only moves to the right; forget what was seen of the page before or after
    let k = 0; while (k < b.length - 3 && !(b[k + 1][1] >= b[k][1] - 4 && b[k + 2][1] - b[k][1] < 260 && b[k + 3][1] >= b[k][1] - 4)) k++;
    let lo = Infinity, at = k; for (let j = k; j < Math.min(b.length, k + 30); j++) if (b[j][1] < lo - 60) { lo = b[j][1]; at = j; } k = at;
    let max = -1; for (; k < b.length; k++) { const [t, x] = b[k]; if (x > max + .6) { if (max > 0 && x - max > 500 && b[k + 2] && b[k + 2][1] < x - 300) continue; max = x; out.push([t, x]); } }
    const stops = []; for (const [t, x] of b.slice(at)) { const s = stops[stops.length - 1]; if (s && Math.abs(s.x - x) < 2.5) s.n++; else stops.push({ t, x, n: 1 }); } const rest = stops.filter(s => s.n > 3);
    const reach = x => { // the bar jumps from note to note and waits there: take the stop before the note if it is much nearer than the one after
      const t = sweep(x); if (t === null) return t; const now = out.find(p => p[0] >= t)[1]; if (now - x < 9) return t; let s = null; for (const r of rest) if (r.t >= out[0][0] && r.t < t && x - r.x < 17 && x - r.x >= 0 && x - r.x < now - x - 2) s = r; return s ? s.t : t; };
    const sweep = x => { if (!out.length || x < out[0][1] - 9 || x > out[out.length - 1][1] + 9) return null; for (const [t, v] of out) if (v >= x - 8) return t; return out[out.length - 1][0]; };
    return { reach, first: out[0]?.[1], last: out[out.length - 1]?.[1], pts: out };
  });
}
function flags(pg, h, st, top, bot) { // tails or beams at the far end of the stem
  if (!st.dir || st.v < .5) return 0; const d = st.dir > 0 ? 1 : -1, tip = (d > 0 ? top : bot) * 5 + pg.tops[h.s] - d * st.len, near = (d > 0 ? top : bot) * 5 + pg.tops[h.s] - d * 11; let best = 0;
  for (const off of [4, 5, 6, -4, -5, -6]) { const x = st.x + off; if (x < 1 || x >= pg.w - 1) continue; let n = 0, run = 0; for (let y = Math.round(tip) - 3 * d; d > 0 ? y < near : y > near; y += d) { const v = y < 0 || y >= pg.h ? 0 : pg.d[y * pg.w + x]; if (v > 105) run++; else { if (run >= 3) n += run > 8.5 ? 2 : 1; run = 0; } } if (run >= 3) n++; best = Math.max(best, Math.min(n, 3)); }
  return best;
}
function dotted(pg, h) { const y0 = pg.tops[h.s] + h.q * 5, line = h.q % 2 === 0; let best = 0; for (const dy of line ? [-5, 5] : [0]) for (let x = Math.round(h.x + 10); x <= h.x + 19; x++) for (let e = -1; e <= 1; e++) { const y = Math.round(y0 + dy + e), s = (a, b) => { const v = pg.d[(y + b) * pg.w + x + a]; return v === undefined ? 0 : v; }; const c = (s(0, 0) + s(-1, 0) + s(1, 0) + s(0, 1) + s(0, -1)) / 5, r = (s(-5, 0) + s(5, 0) + s(0, -5) + s(0, 5) + s(4, 4) + s(-4, -4) + s(4, -4) + s(-4, 4)) / 8; best = Math.max(best, c - 1.6 * r); } return best > 60; }

function chords(pg, left, H, lines, voices) { // heads that share a stem belong together
  const notes = [], maybeRest = [];
  for (const h of H) { if (h.v < .93 && (h.q < -1 || h.q > 9) && !ledgers(pg, h)) continue; if (h.v < .9 && H.some(o => o.s === h.s && o.v > h.v + .1 && o.x - h.x > 13 && o.x - h.x < 36 && Math.abs(o.q - h.q) < 6)) continue; if (lines.some(b => Math.abs(b.x - h.x) < 8)) continue; const was = h.k; if (h.v > .78 && h.k !== 'w') h.k = hollow(pg, h) ? 'h' : 'f'; const st = stem(pg, h); h.st = st; if (h.k === 'w') { if (h.v > .68 && st.v < .93 && (h.v > .76 || st.v < .3)) { notes.push(h); continue; } if (h.v > .8) h.k = 'h'; else continue; } if (st.v >= (h.v > .86 ? .56 : h.v > .72 ? .8 : .93) && h.v > .66) notes.push(h); else if (h.v > (h.k === 'h' ? .8 : .9) && (h.k === 'f' || was === 'h') && (st.v < .3 || h.v > .93)) { h.st = { v: 0, dir: 0, x: h.x, len: 0 }; h.bare = true; notes.push(h); } else if (h.v > .62) maybeRest.push(h); }
  // a stem has its head at one end only: what looks like a head at the other end is a flag or the corner of a beam
  const Y = o => o.q * 5 + pg.tops[o.s]; for (let i = notes.length - 1; i >= 0; i--) { const w = notes[i]; if (w.k !== 'w' && w.v < .86 && notes.some(o => { if (o === w || o.k === 'w' || o.v < w.v + .05 || !o.st.dir) return false; const far = (Y(o) - Y(w)) * o.st.dir; return far > (voices.includes(w.s) ? 12 : Math.max(12, o.st.len - 14)) && far < o.st.len + 12 && (Math.abs(o.st.x - w.st.x) < 4 ? o.st.dir !== w.st.dir || w.v < .82 : w.v < .8 && o.v > w.v + .1 && Math.abs(o.x - w.x) < 11 && far > 19); })) notes.splice(i, 1); }
  const spans = (z, k) => (k.q - z.q) * 5 * -z.st.dir > 0 && Math.abs(k.q - z.q) * 5 < z.st.len - 3;
  const out = []; for (const s of pg.tops.keys()) {
    const a = notes.filter(h => h.s === s).sort((p, q) => p.x - q.x), used = new Set();
    for (const h of a) { if (used.has(h)) continue; const g = [h]; used.add(h);
      for (let more = true; more;) { more = false; for (const k of a) { if (used.has(k) || Math.abs(k.x - h.x) > 15) continue; const ok = (h.k === 'w') !== (k.k === 'w') ? false : h.k === 'w' ? true : h.bare && k.bare ? Math.abs(h.x - k.x) < 4 : g.some(z => z.bare || k.bare ? Math.abs(z.x - k.x) < 2.5 && Math.abs(z.q - k.q) < 9 : Math.abs(z.st.x - k.st.x) < 3.5 || (Math.abs(z.x - k.x) < 3.5 && (spans(z, k) || spans(k, z)))); if (ok) { g.push(k); used.add(k); more = true; } } }
      // the stem stands on the right of the heads when it goes up and on the left when it goes down
      let parts = [g]; if (h.k !== 'w' && g.length > 1) { const far = g.filter(z => z.st.dir).sort((a, b) => b.st.len - a.st.len)[0], sx = far ? far.st.x : h.x, R = g.filter(z => sx > z.x + 2), L = g.filter(z => sx < z.x - 2); const up = Math.min(...g.map(z => z.q)), lo = Math.max(...g.map(z => z.q)); if (R.length && L.length && !R.some(r => L.some(l => Math.abs(l.q - r.q) === 1)) && Math.max(...L.map(z => z.q)) !== Math.min(...R.map(z => z.q)) && lo - up > 3 && Math.min(...R.map(z => z.q)) > Math.max(...L.map(z => z.q))) parts = [g]; if (far) for (const z of g) z.st = { ...far.st, dir: R.length === L.length ? far.st.dir : R.length > L.length ? 1 : -1 }; }
      for (const g of parts) { const qs = g.map(z => z.q), top = Math.min(...qs), bot = Math.max(...qs), ref = g.find(z => z.st.dir) || h, up = ref.st.dir > 0, lead = h.k === 'w' ? h : ref; let n = 0;
        if (lead.k !== 'w' && lead.st.dir) { const end = up ? top : bot, d = up ? -1 : 1, y0 = end * 5 + pg.tops[s]; let len = 0, miss = 0; for (let k = 5; k < 75; k++) { const r = Math.round(y0 + d * k); if (r < 0 || r >= pg.h) break; let v = 0; for (let o = -1; o <= 1; o++) v = Math.max(v, pg.raw[r * pg.w + lead.st.x + o] - .7 * Math.min(pg.raw[r * pg.w + lead.st.x + o - 4], pg.raw[r * pg.w + lead.st.x + o + 4])); if (v > (lead.st.faint ? 12 : (pg.thin || 70) * .45)) { len = k; miss = 0; } else if (k > 9 && ++miss > 3) break; } if (g.length > 1) lead.st = { ...lead.st, len: Math.max(len, 12) }; n = flags(pg, lead, lead.st, top, bot); }
        const hv = g.filter(z => z.k === 'h').reduce((t, z) => t + z.v, 0), fv = g.filter(z => z.k === 'f').reduce((t, z) => t + z.v, 0), side = g.filter(z => lead.st.dir && lead.k !== 'w' ? (lead.st.x - z.x) * lead.st.dir > 0 : true), x = med((side.length ? side : g).map(z => z.x));
        out.push({ s, x, qs, heads: g, kind: lead.k === 'w' ? 'w' : hv > fv ? 'h' : 'f', dir: lead.k === 'w' ? 0 : Math.sign(lead.st.dir), flags: n, bare: g.every(z => z.bare), dot: g.some(z => dotted(pg, z)), v: Math.max(...g.map(z => z.v)) }); } } }
  return { notes: out.sort((a, b) => a.x - b.x), rests: maybeRest };
}
function costs(c, full) { // how well each length fits the printed shape
  const r = []; for (const [d, n] of ALL) { let v = null; const dot = n.endsWith('.'), t = n.endsWith('t');
    if (c.kind === 'w') v = d === Math.min(48, full) ? 0 : null; else if (c.kind === 'h') v = d === 24 ? (c.dot ? .5 : 0) : d === 36 ? (c.dot ? 0 : .7) : null;
    else { const want = { q: 0, e: 1, s: 2 }[n[0]]; if (want === undefined) continue; v = Math.abs(want - c.flags) * (c.bare ? .12 : .55) + (dot !== c.dot ? .45 : 0) + (t ? .15 : 0); }
    if (v !== null && d <= full) r.push([d, v]); } if (c.kind === 'w' && !r.length) r.push([full, 0]); return r;
}
const fits = g => g === 0 || [3, 4, 6, 8, 9, 12, 18, 24, 30, 36, 42, 16, 20, 15, 21, 27, 33, 39, 45, 48, 28, 32, 40, 44].includes(g);
function solve(list, full, rests = []) { // list: chords in one voice and bar, each with b = where the bar says it is, in twelfths
  if (!list.length) return []; const grid = []; for (let b = 0; b < full; b += G) for (const f of FINE) grid.push(b + f); const gapCost = (a, b) => b === a ? 0 : (rests.some(r => r > a - 4 && r < b + 2) ? .12 : b - a < 24 ? GAP : .38) + ((b - a) % 3 ? .5 : 0);
  let layer = new Map(); for (const p of grid) { const e = (p - list[0].b) / G; if (Math.abs(e) > .45 || !fits(p)) continue; layer.set(p, { c: e * e * 9 + (p % 3 ? .12 : p % 6 ? .12 : 0) + gapCost(0, p), prev: null, p }); }
  const hist = [layer];
  for (let i = 1; i <= list.length; i++) { const next = new Map(), cs = costs(list[i - 1], full); for (const [p, st] of hist[i - 1]) for (const [d, v] of cs) { const e = p + d; if (e > full) continue; if (i === list.length) { const g = full - e; if (!fits(g)) continue; const c = st.c + v + gapCost(e, full); const o = next.get(full); if (!o || c < o.c) next.set(full, { c, prev: st, d, p: full }); } else for (const z of grid) { if (z < e || !fits(z - e)) continue; const err = (z - list[i].b) / G; if (Math.abs(err) > .45) continue; const c = st.c + v + err * err * 9 + (z % 3 ? .12 : z % 6 ? .12 : 0) + gapCost(e, z), o = next.get(z); if (!o || c < o.c) next.set(z, { c, prev: st, d, p: z }); } }
    hist.push(next); if (!next.size) return null; }
  const out = []; let z = hist[list.length].get(full); if (!z) return null; const cost = z.c; for (let i = list.length - 1; i >= 0; i--) { out.unshift({ at: z.prev.p, d: z.d }); z = z.prev; } out.cost = cost; return out;
}
function measures(sheet, arr, bars) { // the bar lines in time order, with lines that were missed put back
  let t = []; sheet.pages.forEach((pg, i) => { for (const b of bars[i]) { const a = arr[i], next = a.pts.find(([, x]) => x > b.x + 4); if (next && b.x > a.first - 40) t.push({ t: next[0], x: b.x, page: i, double: b.double }); } });
  t.sort((a, b) => a.t - b.t); t = t.filter((b, i) => !i || b.t - t[i - 1].t > .6); const gap = t.slice(1).map((b, i) => b.t - t[i].t), D = med(gap), out = [];
  t.forEach((b, i) => { out.push(b); const g = gap[i], near = med(gap.slice(Math.max(0, i - 4), i + 5).filter(v => v < D * 1.5).concat(D)); const n = Math.round(g / near); if (g && n > 1 && Math.abs(g / near - n) < .2) for (let k = 1; k < n; k++) out.push({ t: b.t + g * k / n, page: -1, added: true }); });
  const first = Math.min(...arr.map(a => a.pts[0]?.[0] ?? Infinity)), d0 = out[1].t - out[0].t; let u = out[0].t; while (u - d0 > first - .25) { u -= d0; out.unshift({ t: u, page: -1, added: true }); } if (u - first > .2 * d0) out.unshift({ t: first, page: -1, pickup: (u - first) / d0 });
  const last = Math.max(...arr.map(a => a.pts[a.pts.length - 1]?.[0] ?? 0)), dn = med(gap.slice(-3)); while (out[out.length - 1].t + dn * .9 < last) out.push({ t: out[out.length - 1].t + dn, page: -1, added: true }); out.forEach((b, i) => { b.len = (out[i + 1]?.t ?? b.t + dn) - b.t; }); return out;
}
function transcribe(read, sheet, voices) {
  const arr = arrivals(read, sheet), bars = sheet.pages.map(pg => barlines(pg, voices, sheet.left)), hs = sheet.pages.map(pg => heads(pg, sheet.left, voices)), ink = med(sheet.pages.flatMap((pg, i) => thinInk(pg, hs[i])).concat(140)), found = sheet.pages.map((pg, i) => { pg.thin = Math.max(22, Math.min(75, ink * .5)); return chords(pg, sheet.left, hs[i], bars[i], voices); }), M = measures(sheet, arr, bars), D = med(M.filter(m => !m.added && !m.pickup).map(m => m.len));
  // each page starts by repeating the end of the one before: find by how much it moved
  const shift = sheet.pages.map((_, i) => { const a = found[i].notes, b = found[i + 1]?.notes; if (!b || !arr[i].pts.length || !arr[i + 1].pts.length) return null; const guess = arr[i].last - arr[i + 1].first, v = new Map(); for (const p of a) for (const q of b) if ( p.s === q.s && p.qs.join() === q.qs.join()) { if (p.x - q.x < guess - 60 || p.x - q.x > guess + 240) continue; const d = Math.round((p.x - q.x) / 3); for (let e = -1; e <= 1; e++) v.set(d + e, (v.get(d + e) || 0) + (e ? .6 : 1)); } const t = [...v].sort((x, y) => y[1] - x[1])[0]; return t && t[1] >= 2 ? t[0] * 3 : null; });
  const timeAt = (i, x) => { let t = arr[i].reach(x); if (t === null && shift[i] !== null && arr[i + 1]) t = arr[i + 1].reach(x - shift[i]); if (t === null && i && shift[i - 1] !== null) t = arr[i - 1].reach(x + shift[i - 1]); return t; };
  const edge = (i, x) => (i + 1 >= arr.length || (shift[i] !== null && arr[i + 1].pts.length ? x < arr[i + 1].first - 14 + shift[i] : x < arr[i].last + 16)) && x >= arr[i].first - 14; // is this the copy that counts?
  const keys = findKeys(sheet, arr, bars, clefOf(sheet, voices.map(staff => ({ staff, group: staff < voices.length / 2 ? 'w' : 'm' }))));
  // which bar and how far into it
  const ev = []; found.forEach((f, i) => { for (const [k, a] of [['note', f.notes], ['rest', f.rests]]) for (const c of a) { const t = arr[i].reach(c.x); if (t === null || keys.some(k => k.page === i && c.x > k.x - 2 && c.x < k.to)) continue; if (!i && c.v < .8 && c.x < arr[0].first + 40) continue; /* clefs and time signatures at the very start are not notes */ let m = M.length - 1; while (m > 0 && M[m].t > t + .05) m--; ev.push({ ...c, type: k, page: i, t, m, r: (t - M[m].t) / M[m].len }); } });
  const beatsFor = B => M.map((m, i) => { const near = med(M.slice(Math.max(0, i - 3), i + 4).map(z => z.len)); return m.pickup ? Math.max(1, Math.round(m.pickup * B)) : Math.max(1, Math.round(m.len / near * B)) || B; });
  const run = (B, only) => { const beats = beatsFor(B), parts = sheet.tops.map(() => M.map(() => [])); let cost = 0, bad = 0;
    for (const s of only) for (let m = 0; m < M.length; m++) {
      const all = ev.filter(e => e.s === s && e.m === m), full = beats[m] * G, place = e => e.r * full; let ns = all.filter(e => e.type === 'note').sort((a, b) => a.t - b.t || b.v - a.v);
      ns = ns.filter((e, i) => !ns.slice(0, i).some(o => o.page !== e.page && Math.abs(o.t - e.t) < .12 && o.qs.some(q => e.qs.includes(q)))); if (!ns.length) continue; const rests = all.filter(e => e.type === 'rest').map(place);
      // two voices on one staff: stems up and stems down that sound together
      const up = ns.filter(e => e.dir >= 0), dn = ns.filter(e => e.dir < 0), wh = ns.filter(e => e.kind === 'w'); let groups = [ns];
      const clash = ns.some((e, i) => ns.slice(0, i).some(o => Math.abs(o.t - e.t) < .06 * 1)); if (!voices.includes(s) && (clash || (wh.length && ns.length > wh.length))) { const w = wh[0], rest = ns.filter(e => e.kind !== 'w'), u = rest.filter(e => e.dir > 0), d = rest.filter(e => e.dir < 0); groups = wh.length ? (u.length && d.length && rest.some((e, i) => rest.slice(0, i).some(o => Math.abs(o.t - e.t) < .06)) ? [u, d.concat(wh)] : [rest, wh]) : [u, d]; groups = groups.filter(g => g.length); }
      for (const g of groups) { const L = g.map(e => ({ ...e, b: place(e) })); let r = solve(L, full, rests); if (!r) { // drop the weakest shape and try again
          const k = L.slice().sort((a, b) => a.v - b.v); for (const w of k) { const q = L.filter(e => e !== w); r = q.length ? solve(q, full, rests) : null; if (r) { L.splice(L.indexOf(w), 1); break; } } bad++; }
        if (!r) { cost += 3; r = L.map((e, i) => ({ at: Math.round(e.b / 3) * 3, d: 12 })); } cost += r.cost || 0; parts[s][m].push(L.map((e, i) => ({ at: r[i].at, d: r[i].d, qs: e.qs, x: e.x, page: e.page, t: e.t, kind: e.kind, dir: e.dir, v: e.v, flags: e.flags, dot: e.dot, st: e.heads[0].st, sure: !!r.cost || r.cost === 0 }))); } }
    return { beats, parts, cost, bad }; };
  let best = null; for (const B of [4, 3, 2, 6]) { const r = run(B, voices.slice(0, 2)); r.cost += B === 4 ? 0 : .5 * M.length * .1; if (!best || r.cost < best.cost - .5) best = { ...r, B }; } const full = run(best.B, sheet.tops.map((_, i) => i));
  return { ink, measures: M.map((m, i) => ({ t: m.t, len: m.len, beats: full.beats[i], double: m.double, added: m.added, page: m.page, x: m.x })), B: best.B, keys, parts: full.parts, shift, timeAt, edge, arr, bars, found, ev, bad: full.bad };
}
module.exports = { transcribe, arrivals, solve };
