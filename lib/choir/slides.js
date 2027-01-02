'use strict';
// From sung words to slides: the main words in white, and under them, smaller, what the other voices sing.
const plain = s => s.toLowerCase().replace(/[^a-z0-9' ]/gi, '').trim();
const like = (a, b) => { a = plain(a); b = plain(b); if (a === b) return 1; const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return 1 - d[b.length] / Math.max(1, a.length, b.length); };

function joined(list) { // syllables → words with a start, an end and a count of syllables
  const out = []; for (let i = 0; i < list.length;) { let j = i; while (list[j].hyphen && j + 1 < list.length && list[j + 1].t - list[j].t < 6) j++; const g = list.slice(i, j + 1); out.push({ page: g[0].page, x0: g[0].x0, x1: g[g.length - 1].page === g[0].page ? g[g.length - 1].x1 : null, t: g[0].t, last: g[g.length - 1].t, text: g.map(c => c.text).join(''), n: g.length, known: g.every(c => c.known), held: g[g.length - 1].held, sure: Math.min(...g.map(c => c.sure)) }); i = j + 1; }
  out.forEach((w, i) => { const n = out[i + 1]; w.end = Math.min(n ? n.t : 1e9, w.last + (w.held ? 4 : 1.6)); if (/^[.,;:!?]+$/.test(w.text)) w.text = ''; }); return out.filter(w => w.text);
}
function vote(list) { const m = new Map(); for (const w of list) m.set(w.text, (m.get(w.text) || 0) + Math.max(.1, w.sure) * (w.known ? 2 : .5)); return [...m].sort((a, b) => b[1] - a[1])[0][0]; }
function tracks(voices, words) { // voices that sing the same words at the same time become one track
  const all = voices.map((v, i) => ({ ...v, i, words: joined(words[i]) })), T = []; const ends = [];
  for (const v of all) for (const w of v.words) ends.push([w.t, v.i, w]); ends.sort((a, b) => a[0] - b[0]);
  for (const [t, i, w] of ends) { const same = x => x.page === w.page && (Math.abs(x.x0 - w.x0) < 7 && (plain(x.text).startsWith(plain(w.text)) || plain(w.text).startsWith(plain(x.text)))) || x.page === w.page && Math.abs(x.x0 - w.x0) < 13 && (x.x1 === null || w.x1 === null || Math.abs(x.x1 - w.x1) < 14) && !(x.known && w.known && x.sure > .9 && w.sure > .9 && like(x.text, w.text) < .3);
    const q = T.find(o => Math.abs(o.t - t) < .3 && !o.by.includes(i) && o.w.some(same)) || T.find(o => Math.abs(o.t - t) < .3 && !o.by.includes(i) && (like(o.w[0].text, w.text) >= .55 || o.w.some(x => like(x.text, w.text) >= .7))); if (q) { q.by.push(i); q.w.push(w); } else T.push({ t, by: [i], w: [w] }); }
  return T.map(o => ({ t: o.t, last: Math.max(...o.w.map(w => w.last)), end: Math.max(...o.w.map(w => w.end)), text: vote(o.w), n: Math.max(...o.w.map(w => w.n)), by: o.by, known: o.w.some(w => w.known) }));
}
function plan(voices, words) {
  let U = tracks(voices, words); if (!U.length) return [];
  // a stray bit that only one voice shows, in the middle of words that others share, was misread
  U = U.filter((u, i) => { if (u.by.length > 1 || (u.known && plain(u.text).length > 3) || /^oh?[,!]?$/i.test(u.text)) return true; const v = u.by[0], a = U.slice(0, i).reverse().find(o => o.by.includes(v)), b = U.slice(i + 1).find(o => o.by.includes(v)), near = o => o && Math.abs(o.t - u.t) < 3 && o.by.length > 1; return !(near(a) || near(b)); }); const women = i => voices[i].group === 'w', kind = by => by.every(women) ? 'w' : by.some(women) ? 'a' : 'm';
  // 1. cut the song into stretches where somebody is singing
  const P = []; for (const u of U) { const p = P[P.length - 1]; if (p && u.t - p.last < 1.35) { p.u.push(u); p.last = Math.max(p.last, u.last); } else P.push({ u: [u], last: u.last }); }
  // 2. in each stretch the fullest line is the main one; the rest is second
  const main = [], second = []; for (const p of P) { let rest = p.u.slice(), first = true;
    while (rest.length) { // follow one voice at a time through the stretch
      let best = null; for (let i = 0; i < voices.length; i++) { const r = rest.filter(u => u.by.includes(i)); if (!r.length) continue; const s = r.reduce((a, u) => a + u.n, 0) + .2 * r.reduce((a, u) => a + u.by.length, 0) / r.length + (women(i) ? .15 : 0); if (!best || s > best.s) best = { s, r, i }; }
      rest = rest.filter(u => !best.r.includes(u)); // pieces of it that overlap the main words are second, pieces on their own can be main
      const runs = []; for (const u of best.r) { const g = runs[runs.length - 1]; if (g && u.t - g[g.length - 1].last < 1.35) g.push(u); else runs.push([u]); }
      for (const r of first ? [best.r] : runs) { const a = r[0].t, b = r[r.length - 1].last, over = main.some(m => m.p === p && m.t < b + .2 && m.end > a + .4 && m.t > a - 8), busy = main.filter(m => m.p === p && m.t >= a - .3 && m.t <= b + .3).length, by = r[0].by, k = kind([...new Set(r.flatMap(u => u.by))]);
        if (first) main.push(...r.map(u => ({ ...u, p, k }))); else if (!busy && b - a > 6) main.push(...r.map(u => ({ ...u, p, k }))); else second.push({ t: a, end: Math.max(...r.map(u => u.end)), text: r.map(u => u.text).join(' '), words: r, k: k === 'a' ? (main.some(m => m.p === p && m.by.every(i => !women(i))) ? 'w' : by.filter(women).length >= by.length / 2 ? 'w' : 'm') : k, answer: !over || !busy }); void over; }
      first = false; } }
  main.sort((a, b) => a.t - b.t);
  // 3. a short phrase by the men alone, right after the main words, answers them
  for (let i = 0; i < P.length; i++) { const m = main.filter(w => w.p === P[i]); if (!m.length || m.some(w => w.by.some(women)) || !voices.some((_, k) => women(k))) continue; const a = m[0].t, b = m[m.length - 1].last, before = main.filter(w => w.t < a && w.p !== P[i]).pop(); if (b - a > 6 || !before || !before.by.some(women) || a - before.last > 5) continue; for (const w of m) main.splice(main.indexOf(w), 1); second.push({ t: a, end: Math.max(...m.map(w => w.end)), text: m.map(w => w.text).join(' '), words: m, k: 'm', answer: true }); }
  for (let i = second.length - 1; i >= 0; i--) if (second[i].words.length === 1 && (plain(second[i].text).length < 4 || !second[i].words[0].known) && !/^(oh|amen|ah|ooh)/i.test(second[i].text)) second.splice(i, 1);
  second.sort((a, b) => a.t - b.t);
  // 4. a full stop in the middle of a sentence is only a speck in the picture
  main.forEach((w, i) => { const n = main[i + 1]; if (n && /[.!?]$/.test(w.text) && /^[a-z]/.test(n.text)) w.text = w.text.replace(/[.!?]+$/, ''); });
  // 5. lines and slides: break where the music breathes and where the sentence allows it
  const N = main.length, WEAK = /^(a|an|the|of|our|your|his|her|my|their|its|and|but|or|to|in|on|at|by|for|with|from|is|are|be|that|this|these|as|so|who|we|i|you|he|ang|ng|sa|na|ay|mga|si|ni|kay|at)$/i, len = (a, b) => { let n = -1; for (let k = a; k < b; k++) n += main[k].text.length + 1; return n; };
  const pause = i => i >= N ? 9 : main[i].t - main[i - 1].last, B = i => { if (i >= N) return -1; const p = main[i - 1].text, r = pause(i); return 1.1 - (/[.!?;:]$/.test(p) ? .9 : /,$/.test(p) ? .65 : 0) - .75 * Math.min(1.4, Math.max(0, r - .45)) + (WEAK.test(p.replace(/\W/g, '')) ? .9 : 0) - (/^[A-Z]/.test(main[i].text) && !/^I\b/.test(main[i].text) && !/^(God|Lord|Jesus|Christ|Him|His|He|You|Your|King|Spirit|Word|Son|Man|Lamb|One)/.test(main[i].text) ? .35 : 0); };
  const best = [[{ c: 0 }, { c: 1e9 }]]; for (let i = 1; i <= N; i++) { best[i] = [{ c: 1e9 }, { c: 1e9 }]; for (let j = i - 1; j >= 0 && i - j < 14; j--) { const n = len(j, i); if (n > 36 && i - j > 1) break; if (j < i - 1 && pause(j + 1) > 2.3) break; const own = n < 9 ? .45 : n > 31 ? .25 : 0; // state 0 = a slide has just ended, 1 = one line is waiting for its second
      const b = B(i), must = pause(i) > 3.1; if (!must) { const c = best[j][0].c + own + .6 * b; if (c < best[i][1].c) best[i][1] = { c, j, s: 0 }; } const solo = best[j][0].c + own + 1.2 * b + (must ? 0 : .7); if (solo < best[i][0].c) best[i][0] = { c: solo, j, s: 0 }; const two = best[j][1].c + own + 1.2 * b; if (two < best[i][0].c) best[i][0] = { c: two, j, s: 1 }; } }
  const S = []; for (let i = N, s = 0; i > 0;) { const q = best[i][s], g = main.slice(q.j, i), l = { t: g[0].t, last: g[g.length - 1].last, end: g[g.length - 1].end, text: g.map(w => w.text).join(' '), words: g, k: kind([...new Set(g.flatMap(w => w.by))]) }; if (s === 0) S.unshift({ lines: [l], second: [] }); else S[0].lines.unshift(l); i = q.j; s = q.s; }
  for (const q of second) { let s = null, d = 1e9; for (const o of S) { const a = o.lines[0].t, b = o.lines[o.lines.length - 1].end, e = q.t >= a - .5 && q.t <= b + .2 ? 0 : q.t < a ? (a - q.t) * 1.6 : q.t - b; if (e < d) { d = e; s = o; } } if (d > 6 || !s) { S.push({ lines: [{ ...q, last: q.words[q.words.length - 1].last }], second: [] }); S.sort((a, b) => a.lines[0].t - b.lines[0].t); } else s.second.push(q); }
  return S.map((s, i) => { // merge what the second voices sing during one slide
    const out = []; for (const q of s.second.sort((a, b) => a.t - b.t)) { const o = out.find(z => z.k === q.k); if (o) { if (like(o.text, q.text) < .8) o.text += ' ' + q.text; o.end = Math.max(o.end, q.end); o.answer &&= q.answer; } else out.push({ k: q.k, text: q.text, t: q.t, end: q.end, answer: q.answer }); }
    return { id: i + 1, start: s.lines[0].t, end: Math.max(...s.lines.map(l => l.end), ...out.map(o => o.end)), text: s.lines.map(l => l.text).join('\n'), who: s.lines[0].k, second: out.slice(0, 2), doubt: s.lines.flatMap(l => l.words).filter(w => !w.known).map(w => w.text) }; });
}
module.exports = { plan, like };
