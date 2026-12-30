// Projector copy for TV browsers. Built for older browsers with: npm run tv
import { Screen, setKey } from './screen-module.js';
const $ = i => document.getElementById(i), store = { get() { try { return localStorage.getItem('k'); } catch (e) { return null; } }, set(v) { try { v ? localStorage.setItem('k', v) : localStorage.removeItem('k'); } catch (e) {} } };
const screen = new Screen($('s'), { audio: false }); let es, skew = 0;
function watch(k) {
  setKey(k); $('login').style.display = 'none'; if (es) es.close(); es = new EventSource('/events?key=' + encodeURIComponent(k)); let ok = false;
  es.onmessage = e => { ok = true; $('lost').style.display = 'none'; const f = JSON.parse(e.data); if (f && f.sent) { skew = Date.now() - f.sent; if (f.slide.endAt) f.slide.endAt += skew; } if (f && f.slide.kind === 'live') f.slide = { kind: 'text', text: 'Live from the second hall' }; screen.apply(f); };
  es.onerror = () => { if (!ok) { fetch('/events-check?key=' + encodeURIComponent(k)).then(r => { if (r.status === 403) { es.close(); store.set(null); $('login').style.display = 'flex'; } }).catch(() => {}); } else $('lost').style.display = 'block'; if (es.readyState === 2) setTimeout(() => watch(k), 3000); };
}
$('login').onsubmit = e => { e.preventDefault(); fetch('/tv-code?code=' + encodeURIComponent($('code').value.trim())).then(r => r.text().then(t => { if (!r.ok) { $('msg').textContent = t; return; } store.set(t); watch(t); })).catch(() => { $('msg').textContent = 'Cannot reach the church computer.'; }); };
document.body.onclick = e => { if ($('login').style.display === 'none') { screen.audio = !screen.audio; if (screen.player) screen.player.muted = !screen.audio; const d = document.documentElement; if (d.requestFullscreen) d.requestFullscreen().catch(() => {}); } };
const saved = store.get(); if (saved) watch(saved); else $('code').focus();
