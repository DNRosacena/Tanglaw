'use strict';
// Runs outside the main program, so reading a song never makes the projector wait.
const fs = require('fs'), path = require('path');
let stop = null, last = null;
const out = m => process.parentPort.postMessage(m), M = path.join(__dirname, 'models');
const flat = s => ({ voices: s.voices, words: s.words, measures: s.notes.measures, B: s.notes.B, parts: s.notes.parts, tops: s.sheet.tops.length, signs: s.notes.signs });
process.parentPort.on('message', async ({ data: m }) => {
  if (m.do === 'stop') return stop?.abort();
  try {
    if (m.do === 'read') {
      stop = new AbortController(); const { readSong } = require('./song'), { plan } = require('./slides'), ort = require('onnxruntime-web');
      const s = await readSong({ ffmpeg: m.ffmpeg, file: m.file, ort, model: path.join(M, 'read.onnx'), keys: fs.readFileSync(path.join(M, 'read.txt'), 'utf8').split('\n').slice(0, 6623), data: m.data, progress: p => out({ id: m.id, progress: p }), signal: stop.signal });
      last = s.music ? flat(s) : null; const beat = s.music ? s.notes.measures.filter(b => !b.added).map(b => b.len / b.beats).sort((a, b) => a - b)[s.notes.measures.filter(b => !b.added).length >> 1] : null;
      out({ id: m.id, done: { info: { duration: s.info.duration, width: s.info.width, height: s.info.height }, music: s.music, clear: s.clear, sure: s.sure, voices: s.voices, beat, slides: s.music ? plan(s.voices, s.words) : [], notes: last } });
    } else if (m.do === 'probe') { const i = await require('./video').probe(m.ffmpeg, m.file); out({ id: m.id, done: { duration: i.duration, width: i.width, height: i.height, audio: !!i.audio, video: !!i.video } }); }
    else if (m.do === 'score') out({ id: m.id, done: await require('./score').draw(m.song, m.options) });
  } catch (e) { out({ id: m.id, error: e.name === 'AbortError' || stop?.signal.aborted ? 'stopped' : String(e.message || e), stack: e.stack }); }
});
