'use strict';
// Reads a video with the ffmpeg that comes with Tanglaw: its size first, then its pictures one by one.
const { spawn } = require('child_process');
function probe(bin, file) {
  return new Promise((ok, no) => {
    const p = spawn(bin, ['-hide_banner', '-i', file], { windowsHide: true }); let s = '';
    p.stderr.on('data', d => { s += d; }); p.on('error', e => no(e.code === 'ENOENT' ? new Error('ffmpeg is missing from the Tanglaw folder.') : e));
    p.on('close', () => {
      const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(s), v = /Video:.*?(\d{2,5})x(\d{2,5})/.exec(s), f = /([\d.]+) fps/.exec(s), a = /Audio:/.test(s);
      if (!d) return no(new Error('This file could not be read as a video or song.'));
      ok({ duration: +d[1] * 3600 + +d[2] * 60 + +d[3], width: v ? +v[1] : 0, height: v ? +v[2] : 0, fps: f ? +f[1] : 30, audio: a, video: !!v });
    });
  });
}
// Calls fn(frame, number) for each picture. The same memory is used again for the next one.
function frames(bin, file, { w, h, fps, channels = 1, vf = '', from = 0, to = 0, signal }, fn) {
  return new Promise((ok, no) => {
    const size = w * h * channels, buf = Buffer.allocUnsafe(size); let at = 0, n = 0, err = '', dead = false;
    const filt = [fps ? `fps=${fps}` : '', `scale=${w}:${h}:flags=area`, vf].filter(Boolean).join(',');
    const p = spawn(bin, ['-hide_banner', '-loglevel', 'error', '-nostdin', ...(from ? ['-ss', String(from)] : []), ...(to ? ['-to', String(to)] : []), '-i', file, '-an', '-sn', '-vf', filt, '-pix_fmt', channels === 3 ? 'rgb24' : 'gray', '-f', 'rawvideo', '-'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const fail = e => { if (!dead) { dead = true; p.kill(); no(e); } }; signal?.addEventListener('abort', () => fail(new Error('Stopped')));
    p.stdout.on('data', d => { if (dead) return; let o = 0; try { while (o < d.length) { const k = Math.min(size - at, d.length - o); d.copy(buf, at, o, o + k); at += k; o += k; if (at === size) { at = 0; fn(buf, n++); } } } catch (e) { fail(e); } });
    p.stderr.on('data', d => { err = (err + d).slice(-2000); }); p.on('error', fail); p.on('close', c => { if (dead) return; c && !n ? no(new Error(err.trim().split('\n')[0].replace(/^\[[^\]]*\] /, '') || 'The video could not be read.')) : ok(n); });
  });
}
module.exports = { probe, frames };
