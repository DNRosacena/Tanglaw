const $ = i => document.getElementById(i); let f = null;
function fit() { const n = $('now'); let z = innerHeight * .15; n.style.fontSize = z + 'px'; while (z > 14 && (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth)) n.style.fontSize = (z *= .94) + 'px'; }
function draw() {
  const s = f?.slide || {}; $('t').textContent = f?.nav ? [f.nav.title, s.label, f.mode !== 'show' ? { black: 'Screen is black', clear: 'Words are hidden', logo: 'Logo is showing' }[f.mode] : ''].filter(Boolean).join(', ') : '';
  $('now').textContent = s.kind === 'text' ? s.text : s.kind === 'media' || s.kind === 'live' ? s.title : ''; $('next').textContent = f?.next ? 'Next: ' + f.next : ''; $('notes').textContent = f?.notes || ''; $('al').textContent = f?.alert?.text || ''; fit();
}
setInterval(() => { $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); const s = f?.slide; if (s?.kind === 'timer') { const l = Math.max(0, Math.ceil((s.endAt - Date.now()) / 1000)); $('now').textContent = Math.floor(l / 60) + ':' + String(l % 60).padStart(2, '0'); } }, 300);
addEventListener('resize', fit); document.fonts.ready.then(fit); Link.listen(x => { f = x; draw(); });
