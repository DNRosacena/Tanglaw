// Pure helpers: Bible references, song slides, Bible file formats.
const EN = 'Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation'.split('|');
const TL = 'Genesis|Exodo|Levitico|Mga Bilang|Deuteronomio|Josue|Mga Hukom|Ruth|1 Samuel|2 Samuel|1 Mga Hari|2 Mga Hari|1 Mga Cronica|2 Mga Cronica|Ezra|Nehemias|Ester|Job|Mga Awit|Mga Kawikaan|Eclesiastes|Awit ni Solomon|Isaias|Jeremias|Mga Panaghoy|Ezekiel|Daniel|Hosea|Joel|Amos|Obadias|Jonas|Mikas|Nahum|Habakuk|Zefanias|Hagai|Zacarias|Malakias|Mateo|Marcos|Lucas|Juan|Mga Gawa|Mga Taga-Roma|1 Mga Taga-Corinto|2 Mga Taga-Corinto|Mga Taga-Galacia|Mga Taga-Efeso|Mga Taga-Filipos|Mga Taga-Colosas|1 Mga Taga-Tesalonica|2 Mga Taga-Tesalonica|1 Timoteo|2 Timoteo|Tito|Filemon|Mga Hebreo|Santiago|1 Pedro|2 Pedro|1 Juan|2 Juan|3 Juan|Judas|Pahayag'.split('|');
const squash = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(mga|taga|ni)\b/g, '').replace(/[^a-z0-9]/g, '');
const ALIAS = { jn: 42, jhn: 42, mt: 39, mk: 40, mrk: 40, lk: 41, ps: 18, psalm: 18, salmo: 18, awit: 18, sos: 21, songofsongs: 21, phil: 49, php: 49, phlm: 56, phm: 56, jas: 58, jud: 64, judg: 6, jdg: 6, rom: 44, ex: 1, gn: 0, dt: 4, pr: 19, prov: 19, kawikaan: 19, ezek: 25, eze: 25, is: 22, rev: 65, apocalipsis: 65, gawa: 43, hebreo: 57, ez: 25, '1jn': 61, '2jn': 62, '3jn': 63, '1co': 45, '2co': 46, '1th': 51, '2th': 52, '1ti': 53, '2ti': 54, '1tm': 53, '2tm': 54, '1pt': 59, '2pt': 60, '1kgs': 10, '2kgs': 11, roma: 44, corinto1: 45, zep: 35, zech: 37, hab: 34 };
function findBook(q) {
  q = squash(q.trim().replace(/^(iii|3rd)\s/i, '3 ').replace(/^(ii|2nd)\s/i, '2 ').replace(/^(i|1st)\s/i, '1 ')); if (!q) return -1; if (q in ALIAS) return ALIAS[q];
  for (const L of [EN, TL]) { const i = L.findIndex(b => squash(b) === q); if (i >= 0) return i; }
  for (const L of [EN, TL]) { const i = L.findIndex(b => squash(b).startsWith(q)); if (i >= 0) return i; }
  return -1;
}
// Keeps the chosen verses that exist, in order. Verses with no gap become a plain range.
function trimPick(r, last) { const p = r.pick.filter(v => v > 0 && v <= last).sort((a, b) => a - b); r = { ...r, pick: p, v1: p[0] || r.v1, v2: p.at(-1) || r.v2 }; if (!p.length || r.v2 - r.v1 + 1 === p.length) delete r.pick; return r; }
// "john 3:16-18", "Juan 3 16", "ps 23", "1 cor 12:31-13:3", "lam 3:22-23, 25"
function parseRef(s) {
  const more = /^(.*\d)\s*((?:(?:,|;|&|\band\b|\bat\b)\s*\d+(?:\s*[-–]\s*\d+)?\s*)+)$/iu.exec(s);
  if (more) { // more verses of the same chapter
    const r = parseRef(more[1]); if (!r?.v1 || r.c2 !== r.c) return null; const all = new Set(), add = (x, y) => { for (let v = Math.min(x, y); v <= Math.min(Math.max(x, y), 200); v++) all.add(v); }; add(r.v1, r.v2); for (const x of more[2].matchAll(/(\d+)(?:\s*[-–]\s*(\d+))?/g)) add(+x[1], +(x[2] || x[1]));
    return trimPick({ ...r, pick: [...all] }, 200);
  }
  const m = /^\s*((?:[1-3]|i{1,3}|1st|2nd|3rd)?\s*[\p{L}][\p{L}\s.\-]*?)\.?\s*(\d+)?(?:\s*[:. ]\s*(\d+)(?:\s*[-–]\s*(?:(\d+)\s*:\s*)?(\d+))?)?\s*$/iu.exec(s); if (!m) return null;
  const b = findBook(m[1]); if (b < 0) return null; if (!m[2] && squash(m[1]).length < 3) return null; const c = +(m[2] || 1), v1 = m[3] ? +m[3] : null; return { b, c, v1, c2: m[4] ? +m[4] : c, v2: m[5] ? +m[5] : v1, whole: !m[2] };
}
const runs = a => { const o = []; for (const v of a) { const l = o.at(-1); if (l && v === l[1] + 1) l[1] = v; else o.push([v, v]); } return o.map(([x, y]) => x === y ? x : x + '–' + y).join(', '); };
// r.pick lists chosen verses that are not next to each other, as in John 3:16, 18
const refName = (r, lang) => r.pick ? `${(lang === 'Tagalog' ? TL : EN)[r.b]} ${r.c}:${runs(r.pick)}` : `${(lang === 'Tagalog' ? TL : EN)[r.b]} ${r.c}:${r.v1}${r.c2 !== r.c ? `–${r.c2}:${r.v2}` : r.v2 !== r.v1 ? '–' + r.v2 : ''}`;
function versesIn(bible, r) { const out = []; for (let c = r.c; c <= r.c2; c++) { const ch = bible.books[r.b]?.[c - 1]; if (!ch) break; const a = c === r.c ? r.v1 : 1, z = c === r.c2 ? Math.min(r.v2, ch.length) : ch.length; for (let v = a; v <= z; v++) if (ch[v - 1] && (!r.pick || r.pick.includes(v))) out.push({ c, v, t: ch[v - 1] }); } return out; }

const SECTION = /^\s*\[?\s*((?:verse|chorus|pre-?chorus|bridge|tag|intro|ending|outro|refrain|interlude|koro|talata|slide)(?:\s*\d+)?)\s*\]?\s*:?\s*$/i;
function songSections(lyrics) {
  const out = []; let cur = null;
  for (const raw of lyrics.replace(/\r/g, '').split('\n')) { const m = SECTION.exec(raw) || /^\s*\[([^\]]+)\]\s*$/.exec(raw); if (m) { const n = m[1].trim(); cur = { name: n[0].toUpperCase() + n.slice(1), lines: [] }; out.push(cur); } else { if (!cur) { if (!raw.trim()) continue; cur = { name: '', lines: [] }; out.push(cur); } cur.lines.push(raw.trim()); } }
  return out.map(s => ({ name: s.name, slides: s.lines.join('\n').split(/\n\s*\n+/).map(x => x.trim()).filter(Boolean) }));
}
function songSlides(song, maxLines = 0) {
  let secs = songSections(song.lyrics || ''); const missing = [];
  if ((song.order || '').trim()) { const all = secs; secs = []; for (const n of song.order.split(',').map(x => x.trim()).filter(Boolean)) { const s = all.find(x => squash(x.name) === squash(n)) || all.find(x => squash(x.name).replace(/^([a-z])[a-z]*(\d*)$/, '$1$2') === squash(n)); s ? secs.push(s) : missing.push(n); } if (!secs.length) secs = all; }
  const out = []; for (const s of secs) for (const t of s.slides) { const l = t.split('\n'); if (maxLines && l.length > maxLines) { const parts = Math.ceil(l.length / maxLines), n = Math.ceil(l.length / parts); for (let i = 0; i < l.length; i += n) out.push({ label: s.name, text: l.slice(i, i + n).join('\n') }); } else out.push({ label: s.name, text: t }); }
  out.missing = missing; return out;
}
// Whole-word search. Accents are ignored; each letter keeps its place so matches can be highlighted.
const plain = s => Array.from(s, c => { const b = c.normalize('NFD')[0]; return b.length === c.length ? b : c; }).join('').toLowerCase();
const WORD = /[\p{L}\p{N}]+/gu, L0 = '(?<![\\p{L}\\p{N}])', L1 = '(?![\\p{L}\\p{N}])', GAP = '[^\\p{L}\\p{N}]+';
// living water = both words anywhere; "living water" = side by side; heal* = heal, healed, healing; pag-ibig = pagibig
function wordQuery(q) {
  const terms = []; for (const m of q.replace(/[“”]/g, '"').matchAll(/"([^"]*)"?|(\S+)/g)) { const t = m[1] ?? m[2], w = plain(t).replace(/([\p{L}\p{N}])[-‐‑–]([\p{L}\p{N}])/gu, '$1$2').match(WORD); if (w) terms.push(new RegExp(L0 + w.map(x => [...x].join('[-‐‑–]?')).join(GAP) + (/\*$/.test(t) ? '' : L1), 'gu')); } return terms;
}
function findVerses(bible, q) {
  const T = wordQuery(q), out = []; if (!T.length) return out; const text = bible.plain ||= bible.books.map(b => b.map(c => c.map(v => v ? plain(v) : ''))); // kept, so later searches are instant
  text.forEach((b, bi) => b.forEach((c, ci) => c.forEach((p, vi) => { if (p && T.every(t => { t.lastIndex = 0; return t.test(p); })) out.push({ b: bi, c: ci + 1, v1: vi + 1, c2: ci + 1, v2: vi + 1, t: bible.books[bi][ci][vi] }); }))); return out;
}
// Cuts a text into [words, isMatch] pieces for highlighting.
function marks(t, q) { const p = plain(t), hit = wordQuery(q).flatMap(r => [...p.matchAll(r)].map(m => { let e = m.index + m[0].length; while (/\*/.test(q) && /[\p{L}\p{N}]/u.test(p[e] || '')) e++; return [m.index, e]; })).sort((a, b) => a[0] - b[0]), out = []; let i = 0; for (const [a, z] of hit) { if (a < i) continue; out.push([t.slice(i, a), false], [t.slice(a, z), true]); i = z; } out.push([t.slice(i), false]); return out; }
// Songs match while typing: every typed word must begin a word in the song.
function songHit(s, q) { const w = plain(q).match(WORD) || [], has = t => { const p = plain(t || ''); return w.every(x => new RegExp(L0 + x, 'u').test(p)); }; return !w.length || has(s.title) ? 2 : has(s.title + ' ' + s.author + ' ' + s.lyrics) ? 1 : 0; }
// Splits a passage into slides. In two languages, each slide holds the same verses.
function verseSlides(bibles, r, { perSlide = 0, numbers = true, brackets = true, limit = 420 } = {}) { // 0 keeps the whole passage on one slide
  if (!perSlide) perSlide = limit = Infinity;
  const A = versesIn(bibles[0], r), B = bibles[1] ? versesIn(bibles[1], r) : null, out = [], fmt = v => (numbers ? v.v + ' ' : '') + (brackets ? v.t : v.t.replace(/[\[\]]/g, '')); let g = [];
  const flush = () => { if (!g.length) return; const f = g[0], z = g.at(-1), ref = { b: r.b, c: f.c, v1: f.v, c2: z.c, v2: z.v }; if (r.pick && z.v - f.v >= g.length) ref.pick = g.map(x => x.v); const b = B && B.filter(v => g.some(x => x.c === v.c && x.v === v.v)); const cap = refName(ref, bibles[0].lang) + ' ' + bibles[0].abbr + (B ? ' / ' + bibles[1].abbr : ''); out.push({ label: 'Verse ' + refName(ref, 'English').slice(EN[r.b].length + 1), text: g.map(fmt).join(' '), text2: b ? b.map(fmt).join(' ') || '—' : null, caption: cap, ref: cap, bare: refName(ref, bibles[0].lang), abbr: bibles.slice(0, B ? 2 : 1).map(x => x.abbr), refs: bibles.map(x => refName(ref, x.lang) + ' ' + x.abbr) }); g = []; };
  for (const v of A) { if (g.length && (g.length >= perSlide || g.reduce((n, x) => n + x.t.length, 0) + v.t.length > limit)) flush(); g.push(v); } flush(); return out;
}
function readBible({ text, ext, name }) {
  const books = Array.from({ length: 66 }, () => []); let title = name, n = 0; const put = (b, c, v, t) => { t = (t || '').replace(/\s+/g, ' ').trim(); if (b < 0 || b > 65 || !(c > 0 && c < 200) || !(v > 0 && v < 200) || !t) return; const B = books[b]; while (B.length < c) B.push([]); const C = B[c - 1]; while (C.length < v) C.push(null); C[v - 1] = t; n++; };
  if (ext === 'json') { const d = JSON.parse(text); title = d.translation || d.name || name; (d.books || []).forEach((b, i) => { if (Array.isArray(b)) b.forEach((c, ci) => c.forEach((t, vi) => put(i, ci + 1, vi + 1, t))); else { const k = findBook(b.name || ''); (b.chapters || []).forEach(c => c.verses.forEach(v => put(k >= 0 ? k : i, +c.chapter, +v.verse, v.text))); } }); }
  else {
    const d = new DOMParser().parseFromString(text, 'text/xml'); if (d.querySelector('parsererror')) throw new Error('The file is damaged or is not XML.'); const q = (e, s) => [...e.querySelectorAll(s)];
    const zef = q(d, 'BIBLEBOOK, biblebook'), osong = q(d, 'bible > b'), osis = q(d, 'verse[osisID]');
    if (zef.length) { title = d.documentElement.getAttribute('biblename') || name; zef.forEach(b => { const i = +b.getAttribute('bnumber') - 1; q(b, 'CHAPTER, chapter').forEach(c => q(c, 'VERS, vers').forEach(v => put(i, +c.getAttribute('cnumber'), parseInt(v.getAttribute('vnumber')), v.textContent))); }); }
    else if (osong.length) osong.forEach((b, i) => { const k = findBook(b.getAttribute('n') || ''); q(b, 'c').forEach(c => q(c, 'v').forEach(v => put(k >= 0 ? k : i, +c.getAttribute('n'), parseInt(v.getAttribute('n')), v.textContent))); });
    else if (osis.length) { const ids = []; osis.forEach(v => { const [b, c, x] = v.getAttribute('osisID').split(' ')[0].split('.'); let k = ids.indexOf(b); if (k < 0) k = ids.push(b) - 1; const f = findBook(b); q(v, 'note').forEach(e => e.remove()); put(f >= 0 ? f : k, +c, +x, v.textContent); }); title = d.querySelector('work > title')?.textContent || name; }
    else throw new Error('This Bible format is not supported. Use Zefania XML, OpenSong XML, OSIS XML or JSON.');
  }
  if (n < 50) throw new Error('No verses were found in that file.'); return { name: title, abbr: (/^[A-Za-z0-9]{2,8}(?=:|$)/.exec(title) || [name.slice(0, 10)])[0], books, count: n };
}
function readSongText({ name, text }) { const lines = text.replace(/^\ufeff/, '').replace(/\r/g, '').split('\n'); return { title: name, author: '', lyrics: lines.join('\n').trim() }; }
if (typeof module !== 'undefined') module.exports = { parseRef, refName, versesIn, findVerses, wordQuery, marks, songHit, songSlides, verseSlides, findBook, EN, TL };
