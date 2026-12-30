'use strict';
// Each job (recording, stream) is its own ffmpeg process fed by its own recorder,
// so a dropped internet connection cannot damage the recording.
const { spawn } = require('child_process'), path = require('path'), fs = require('fs');
const NAMES = { record: 'recording', stream: 'stream' };
class Encoder {
  constructor(bin, notify) { this.bin = bin; this.notify = notify; this.jobs = {}; }
  busy() { return Object.keys(this.jobs).map(j => NAMES[j]); }
  start({ job, url, folder, copy, fps, kbps }) {
    if (!NAMES[job]) throw new Error('Unknown job');
    this.kill(job);
    let out, file = null;
    if (job === 'stream') {
      if (!/^rtmps?:\/\/[^\s]+$/i.test(url || '')) throw new Error('Enter a server address that starts with rtmp:// or rtmps://.');
      out = ['-flvflags', 'no_duration_filesize', '-f', 'flv', url];
    } else {
      fs.mkdirSync(folder, { recursive: true });
      const d = new Date(), p = n => String(n).padStart(2, '0');
      file = path.join(folder, `Service ${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.mkv`);
      out = ['-f', 'matroska', file]; // mkv stays playable even if the PC loses power
    }
    const v = copy ? ['-c:v', 'copy'] : ['-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p', '-r', String(fps), '-g', String(fps * 2), '-b:v', kbps + 'k', '-maxrate', kbps + 'k', '-bufsize', kbps * 2 + 'k'];
    const p = spawn(this.bin, ['-hide_banner', '-loglevel', 'warning', '-fflags', '+genpts', '-i', 'pipe:0', '-map', '0:v:0', '-map', '0:a:0?', ...v, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', 'aresample=async=1', ...out], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
    const j = { p, file, stopping: false, log: '', bytes: 0 };
    this.jobs[job] = j;
    p.stdin.on('error', () => {});
    p.stderr.on('data', d => { j.log = (j.log + d).slice(-3000); });
    const end = why => {
      if (this.jobs[job] !== j) return; delete this.jobs[job];
      let text = j.stopping ? null : (why || j.log.trim().split('\n').pop() || 'The encoder stopped.');
      if (text && url) text = text.split(url).join('the server');
      this.notify({ job, state: j.stopping ? 'stopped' : 'failed', file, error: text });
    };
    p.on('error', e => end(e.code === 'ENOENT' ? 'ffmpeg is missing from the Tanglaw folder.' : e.message));
    p.on('close', () => end());
    return { file };
  }
  write(job, buf) {
    const j = this.jobs[job]; if (!j || j.stopping || !j.p.stdin.writable) return;
    // If the connection cannot keep up, stop instead of filling the PC's memory; the operator window reconnects.
    if (j.p.stdin.writableLength > 40e6) { j.log = 'The internet connection is too slow for this quality.'; j.p.kill(); return; }
    j.p.stdin.write(Buffer.from(buf));
  }
  stop(job) { const j = this.jobs[job]; if (!j) return; j.stopping = true; j.p.stdin.end(); setTimeout(() => { try { j.p.kill(); } catch {} }, 8000).unref(); }
  kill(job) { const j = this.jobs[job]; if (j) { delete this.jobs[job]; try { j.p.stdin.end(); setTimeout(() => j.p.kill(), 2000).unref(); } catch {} } }
  stopAll() { for (const j of Object.keys(this.jobs)) this.stop(j); }
}
module.exports = { Encoder };
