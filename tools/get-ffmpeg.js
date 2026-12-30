// Downloads the Windows encoder and checks that it is exactly the expected file.
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const URL_ = 'https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-win32-x64.gz', SHA = '04e1307997530f9cf2fe35cba2ca7e8875ca91da02f89d6c7243df819c94ad00', out = path.join(__dirname, '../bin/ffmpeg.exe');
const sum = b => crypto.createHash('sha256').update(b).digest('hex');
(async () => {
  if (fs.existsSync(out) && sum(fs.readFileSync(out)) === SHA) return console.log('ffmpeg is ready');
  const r = await fetch(URL_); if (!r.ok) throw new Error('Download failed: ' + r.status); const b = zlib.gunzipSync(Buffer.from(await r.arrayBuffer())); if (sum(b) !== SHA) throw new Error('ffmpeg.exe is not the expected file');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, b); console.log('ffmpeg downloaded');
})().catch(e => { console.error(e.message); process.exit(1); });
