// Builds app/tv.js for older TV browsers from the same drawing code as the projector.
const fs = require('fs'), path = require('path'), out = path.join(__dirname, 'screen-module.js');
fs.writeFileSync(out, fs.readFileSync(path.join(__dirname, '../app/screen.js'), 'utf8') + '\nexport { Screen, setKey }; function setKey(k) { netKey = encodeURIComponent(k); }\n');
require('esbuild').buildSync({ entryPoints: [path.join(__dirname, 'tv.js')], bundle: true, target: 'chrome56', outfile: path.join(__dirname, '../app/tv.js') });
