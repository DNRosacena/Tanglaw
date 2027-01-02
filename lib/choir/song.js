'use strict';
// The whole reading, from video file to song: pages → staves → notes → words → times.
const fs = require('fs'), path = require('path');
const { probe } = require('./video'), { readPages } = require('./pages'), { readSheet } = require('./sheet'), { transcribe } = require('./music'), W = require('./words'), { signs } = require('./signs');
const NAMES = [['Soprano', 'w'], ['Mezzo-Soprano', 'w'], ['Mezzo', 'w'], ['Alto', 'w'], ['Contralto', 'w'], ['Tenor', 'm'], ['Baritone', 'm'], ['Bass', 'm'], ['Women', 'w'], ['Men', 'm'], ['Piano', 'p'], ['Organ', 'p']];
const MORE = "ultimate worship worshiping praise praises hallelujah alleluia hosanna savior saviour redeemer redeemed awesome amazing forever evermore overcome overcame resurrection crucified risen reign reigns magnify glorify victorious victory surrender unfailing breakthrough worthy beautiful wonderful marvelous splendor majesty ministry gospel nations generation generations jesus christ christmas calvary emmanuel immanuel cornerstone freedom darkness brighter greater stronger better sweeter deeper higher closer jesus' achieved unfulfilled treasures empty journey pleasure pleasures wealth fame resources world's heaven's won't can't don't i'm i've i'll you've you'll you're we've we'll we're they're he's he'll it's that's there's let's who's what's ev'ry ev'rything heav'n giv'n pow'r o'er 'tis 'twas";
function lists(data) { const en = new W.WordList(), tl = new W.WordList(), put = (l, f) => { try { l.add(JSON.stringify(JSON.parse(fs.readFileSync(path.join(data, f), 'utf8')))); } catch { /* one list less */ } }; put(en, 'kjv.json'); put(en, 'hymns.json'); put(tl, 'adb.json'); for (const l of [en, tl]) l.n.forEach((v, k) => { if (k.length < 3 && v < 40) l.n.delete(k); }); en.add(MORE, 30); return [en, tl]; }

async function names(reader, sheet, voices) { // the labels at the left of the first page
  const pg = sheet.pages[0], out = [], crop = (y0, y1, x1) => { const f = 48 / (y1 - y0), w = Math.round(x1 * f), d = new Float32Array(w * 48); for (let r = 0; r < 48; r++) for (let x = 0; x < w; x++) { const X = Math.floor(x / f), Y = Math.round(y0 + r / f); d[r * w + x] = Math.min(1, (pg.raw[Y * pg.w + X] || 0) / 150); } return { w, d }; };
  for (const v of voices) { let best = null, top = .55; for (const [a, b] of [[-26, -2], [-34, -8], [8, 32], [-18, 6]]) for (const x1 of [130, 190]) { const y = Math.round(sheet.tops[v]); if (y + a < 0) continue; const [r] = await reader.read([crop(y + a, y + b, x1)]); for (const [n, g] of NAMES) { const s = W.near(r.text, n); if (s > top) { top = s; best = [n, g]; } } } out.push(best); }
  const n = voices.length, usual = { 1: ['Voice'], 2: ['Women', 'Men'], 3: ['Soprano', 'Alto', 'Men'], 4: ['Soprano', 'Alto', 'Tenor', 'Bass'], 5: ['Soprano', 'Mezzo', 'Alto', 'Tenor', 'Bass'], 6: ['Soprano', 'Mezzo', 'Alto', 'Tenor', 'Baritone', 'Bass'] }[n] || voices.map((_, i) => 'Voice ' + (i + 1));
  return out.map((b, i) => b && b[1] !== 'p' ? { name: b[0], group: b[1] } : { name: usual[i], group: NAMES.find(q => q[0] === usual[i])?.[1] || (i < n / 2 ? 'w' : 'm') });
}
function place(words, music) { // give every word the time of its note
  for (const v of words) for (const c of v) { const mid = (c.x0 + c.x1) / 2; let best = null, d = 26; for (const n of music.parts[c.v].flat(2)) if (n.page === c.page) { const e = Math.abs(n.x - mid); if (e < d) { d = e; best = n; } } c.t = best ? best.t : music.timeAt(c.page, mid); c.noted = !!best; if (best) { const m = music.measures.findIndex(z => music.parts[c.v][music.measures.indexOf(z)].some(g => g.includes(best))); c.bar = m; c.at = best.at; } }
  return words.map(v => v.filter(c => c.t !== null).sort((a, b) => a.t - b.t || a.x0 - b.x0));
}
async function readSong({ ffmpeg, file, ort, model, keys, data, progress = () => {}, signal }) {
  const info = await probe(ffmpeg, file), step = (name, a, b) => p => progress({ step: name, p: a + (b - a) * p }); if (!info.video) throw new Error('This file has no picture');
  const read = await readPages(ffmpeg, file, info, { progress: step('Finding the pages', 0, .5), signal }); if (!read.pages.length) return { info, music: false };
  progress({ step: 'Reading the notes', p: .5 }); const sheet = readSheet(read); if (!sheet) return { info, music: false };
  const all = sheet.tops.map((_, i) => i), lines = W.bands(sheet, all), voices = all.filter(i => lines[i] && i < all.length - (all.length > 2 ? 2 : 0)); if (!voices.length || read.bar.length < 20) return { info, music: false };
  const music = transcribe(read, sheet, voices); progress({ step: 'Reading the words', p: .6 });
  const reader = await W.Reader.open(ort, model, keys), label = await names(reader, sheet, voices); let words = await W.readWords(reader, sheet, voices, music.edge, { progress: step('Reading the words', .6, .9), signal });
  const [en, tl] = lists(data), hits = l => words.flat().filter(c => c.text.length > 2 && l.score(c.text)).length, list = hits(tl) > hits(en) * 1.15 ? tl : en, sure = words.flat().reduce((a, c) => a + (c.sure > .8 ? 1 : 0), 0) / Math.max(1, words.flat().length);
  W.agree(words, list); await W.reread(reader, words, list, { progress: step('Checking the words', .9, .99), signal }); words = place(words, music);
  // before a voice has sung its first word, a doubtful note on the first page is part of a clef or a time signature
  voices.forEach((v, i) => { const t = words[i][0]?.t ?? Infinity; for (const m of music.parts[v]) for (const g of m) for (let k = g.length - 1; k >= 0; k--) if (g[k].page === 0 && g[k].t < t - .05 && g[k].v < .88) g.splice(k, 1); }); music.parts = music.parts.map(p => p.map(m => m.filter(g => g.length)));
  music.signs = signs(sheet, music, voices.map((v, i) => ({ staff: v, ...label[i] })));
  return { info, music: true, clear: sure > .6, sure, sp: sheet.sp, voices: voices.map((v, i) => ({ staff: v, ...label[i] })), words, notes: music, sheet, language: list === tl ? 'tl' : 'en' };
}
module.exports = { readSong, lists };
