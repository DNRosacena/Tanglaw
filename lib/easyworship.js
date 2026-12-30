'use strict';
const fs = require('fs'), path = require('path');
function findDb(dir, depth = 0) {
  let best = null, list; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return null; }
  const names = list.filter(e => e.isFile()).map(e => e.name);
  const s = names.find(n => /^songs\.db$/i.test(n)), w = names.find(n => /^songwords\.db$/i.test(n));
  if (s && w) best = { songs: path.join(dir, s), words: path.join(dir, w), t: fs.statSync(path.join(dir, s)).mtimeMs };
  if (depth < 7) for (const e of list) if (e.isDirectory()) { const b = findDb(path.join(dir, e.name), depth + 1); if (b && (!best || b.t > best.t)) best = b; }
  return best;
}
const CP = new TextDecoder('windows-1252');
function rtfToText(rtf) {
  if (!/^\s*\{\\rtf/.test(rtf)) return rtf;
  let out = '', i = 0, uc = 1, skip = 0; const stack = []; let ignore = false;
  const put = s => { if (ignore) return; if (skip > 0) { skip--; return; } out += s; };
  while (i < rtf.length) {
    const c = rtf[i];
    if (c === '{') { stack.push([ignore, uc]); i++; }
    else if (c === '}') { [ignore, uc] = stack.pop() || [false, 1]; i++; }
    else if (c === '\\') {
      const n = rtf[i + 1];
      if (n === "'") { put(CP.decode(Uint8Array.of(parseInt(rtf.substr(i + 2, 2), 16) || 32))); i += 4; }
      else if (n === '*') { ignore = true; i += 2; }
      else if (/[a-z]/i.test(n || '')) {
        const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(rtf.slice(i, i + 60)); i += m[0].length; const w = m[1], v = m[2];
        if (/^(fonttbl|colortbl|stylesheet|info|pict|header|footer|generator)$/.test(w)) ignore = true;
        else if (w === 'uc') uc = +v;
        else if (w === 'u') { if (!ignore) { out += String.fromCharCode((+v + 65536) % 65536); skip = uc; } }
        else if (w === 'par' || w === 'line') { skip = 0; put('\n'); }
        else if (w === 'sdslidemarker') { skip = 0; put('\n\n'); }
        else if (w === 'tab') put(' '); else if (w === 'emdash') put('—'); else if (w === 'endash') put('–');
        else if (w === 'lquote') put('‘'); else if (w === 'rquote') put('’'); else if (w === 'ldblquote') put('“'); else if (w === 'rdblquote') put('”');
      } else { if (n === '~') put(' '); else if ('{}\\'.includes(n)) put(n); i += 2; }
    } else if (c === '\r' || c === '\n') i++;
    else { put(c); i++; }
  }
  return out;
}
const LABEL = /^\s*(verse|chorus|pre-?chorus|bridge|tag|intro|ending|outro|slide|refrain|interlude|koro|talata)\s*(\d*)\s*:?\s*$/i;
function toLyrics(text) {
  return text.replace(/\r/g, '').split('\n').map(l => { const m = LABEL.exec(l); return m ? `\n[${m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()}${m[2] ? ' ' + m[2] : ''}]` : l.trim(); })
    .join('\n').replace(/\n{3,}/g, '\n\n').replace(/(\[[^\]]+\])\n\n/g, '$1\n').trim();
}
async function importEasyWorship(dir) {
  const f = findDb(dir);
  if (!f) throw new Error('No EasyWorship 6 or 7 song database was found in that folder. Look for the folder that has Songs.db and SongWords.db.');
  const SQL = await require('sql.js')();
  const open = p => { const b = fs.readFileSync(p); if (b[18] === 2) b[18] = b[19] = 1; return new SQL.Database(b); }; // work on a copy in memory; the original is never changed
  const rows = (db, q) => { const r = db.exec(q)[0]; return r ? r.values.map(v => Object.fromEntries(r.columns.map((c, i) => [c, v[i]]))) : []; };
  const words = new Map(), W = open(f.words), D = open(f.songs);
  for (const r of rows(W, 'SELECT song_id, words FROM word')) words.set(r.song_id, (words.has(r.song_id) ? words.get(r.song_id) + '\n\n' : '') + toLyrics(rtfToText(r.words instanceof Uint8Array ? CP.decode(r.words) : String(r.words || ''))));
  const songs = []; let empty = 0;
  for (const s of rows(D, 'SELECT rowid AS rid, * FROM song')) { const lyrics = words.get(s.rid); if (!lyrics) { empty++; continue; } songs.push({ title: String(s.title || 'Untitled'), author: String(s.author || ''), copyright: String(s.copyright || ''), ccli: String(s.reference_number || ''), lyrics }); }
  W.close(); D.close();
  return { songs, empty, from: path.dirname(f.songs) };
}
module.exports = { importEasyWorship, rtfToText, toLyrics };
