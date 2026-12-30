// Second hall receiver. Keeps the last picture on screen while it reconnects.
const $ = i => document.getElementById(i), v = $('v'); let key = null, es = null, pc = null, id = null, state = 'off', since = 0, ice = [];
const note = t => { $('note').textContent = t; if (window.api) report(t || 'Connected to the main hall', !!t); };
const root = window.api ? '/link' : ''; let cfg = null, local = null; const report = window.api ? (t, bad) => api.send('hall-state', { text: t, bad: !!bad, sending: !!(local && local.getTracks().length) }) : () => {};
const post = m => fetch(root + '/rtc?key=' + encodeURIComponent(key) + '&id=' + id, { method: 'POST', body: JSON.stringify(m) }).then(r => { if (r.status === 410) open(); }).catch(() => {});
function closePc() { if (pc) { pc.onconnectionstatechange = pc.ontrack = pc.onicecandidate = null; pc.close(); pc = null; } }
function open() {
  if (es) es.close(); closePc(); id = null; state = 'joining'; since = Date.now(); es = new EventSource(root + '/rtc?key=' + encodeURIComponent(key));
  es.onmessage = async e => {
    const m = JSON.parse(e.data);
    if (m.type === 'hello') { id = m.id; state = 'joining'; since = Date.now(); post({ type: 'join', send: !!local }); }
    else if (m.type === 'wait') { state = 'waiting'; note('Waiting for the main hall to turn on the Online picture'); }
    else if (m.type === 'full') { state = 'waiting'; note('Three other screens are already connected'); }
    else if (m.type === 'bye') { closePc(); state = 'waiting'; note('Reconnecting to the main hall'); }
    else if (m.type === 'ice') { if (pc && pc.remoteDescription) pc.addIceCandidate(m.ice).catch(() => {}); else ice.push(m.ice); }
    else if (m.type === 'offer') try {
      closePc(); ice = []; const p = pc = new RTCPeerConnection(); state = 'connecting'; since = Date.now();
      p.ontrack = t => { try { t.receiver.jitterBufferTarget = 250; } catch (x) { /* older browser */ } if (v.srcObject !== t.streams[0]) { v.srcObject = t.streams[0]; v.muted = false; v.play().catch(() => { v.muted = true; v.play(); note('Click anywhere to turn on the sound'); }); } }; // a quarter second of buffer hides Wi-Fi hiccups
      p.onicecandidate = c => c.candidate && post({ type: 'ice', ice: c.candidate.toJSON() });
      p.onconnectionstatechange = () => { if (p !== pc) return; since = Date.now(); state = p.connectionState; if (state === 'connected' && !v.muted) note(''); if (state === 'disconnected' || state === 'failed') note('Reconnecting to the main hall'); };
      await p.setRemoteDescription({ type: 'offer', sdp: m.both ? m.sdp.replace(/(a=fmtp:\d+ [^\r\n]*(?:profile-level-id|level-asymmetry)[^\r\n]*)/g, `$1;x-google-start-bitrate=${Math.round(m.kbps * .6)}`).replace(/useinbandfec=1/g, 'useinbandfec=1;stereo=1;maxaveragebitrate=128000') : m.sdp });
      if (local && m.both) for (const t of p.getTransceivers()) { const k = local.getTracks().find(x => x.kind === t.receiver.track.kind); if (!k) continue; t.direction = 'sendrecv'; await t.sender.replaceTrack(k); }
      const a = await p.createAnswer(); a.sdp = a.sdp.replace(/useinbandfec=1/g, 'useinbandfec=1;stereo=1;maxaveragebitrate=160000'); await p.setLocalDescription(a); await post({ type: 'answer', sdp: a.sdp }); for (const i of ice.splice(0)) p.addIceCandidate(i).catch(() => {});
      const s = p.getSenders().find(x => x.track && x.track.kind === 'video'), q = s && s.getParameters(); if (q && q.encodings.length) { q.encodings[0].maxBitrate = m.kbps * 1000; q.degradationPreference = 'balanced'; s.setParameters(q).catch(() => {}); }
    } catch (x) { console.error(x); state = 'waiting'; }
  };
  es.onerror = () => { note('Reconnecting to the main hall'); if (es.readyState === 2) fetch(root + '/hall-check?key=' + encodeURIComponent(key)).then(r => { if (r.status === 403) { stop('Enter the new code.'); } }).catch(() => {}); };
}
function stop(t) { es.close(); closePc(); key = null; if (window.api) { note('The main hall changed its code'); return; } try { localStorage.removeItem('k'); } catch (x) { /* private mode */ } $('login').hidden = false; $('msg').textContent = t; note(''); }
setInterval(() => { if (!key) return; const age = Date.now() - since; if (es.readyState === 2 && age > 4000) return open(); if (id && (state === 'waiting' || (state !== 'connected' && age > 8000) || (state === 'disconnected' && age > 4000))) { since = Date.now(); post({ type: 'join', send: !!local }); } }, 3000);
$('login').onsubmit = async e => { e.preventDefault(); full(); try { const r = await fetch('/tv-code?code=' + encodeURIComponent($('code').value.trim())), t = await r.text(); if (!r.ok) { $('msg').textContent = t; return; } start(t); } catch (x) { $('msg').textContent = 'Cannot reach the main hall’s PC. Check the network.'; } };
function start(k) { key = k; try { localStorage.setItem('k', k); } catch (x) { /* private mode */ } $('login').hidden = true; note('Connecting to the main hall'); open(); }
function full() { const d = document.documentElement; if (d.requestFullscreen && !document.fullscreenElement) d.requestFullscreen().catch(() => {}); }
document.onclick = () => { if (!key) return; full(); if (v.muted) { v.muted = false; v.play().catch(() => {}); note(''); } };
let idle; document.onmousemove = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2000); };
if (window.api) join(); else { let saved = null; try { saved = localStorage.getItem('k'); } catch (x) { /* private mode */ } if (saved) start(saved); else $('code').focus(); }
/* Inside Tanglaw: also sends this hall's camera and microphone. */
async function join() {
  $('login').hidden = true; cfg = await api.call('hall-config'); await devices(); navigator.mediaDevices.addEventListener('devicechange', async () => { if (missing) { await devices(); if (local && key) open(); } });
  for (;;) { note('Connecting to the main hall'); let r = null; try { r = await fetch(root + '/tv-code?code=' + encodeURIComponent(cfg.code)); } catch (x) { /* try again */ } if (r && r.ok) { key = await r.text(); return open(); } note(r && r.status === 403 ? 'The code is not right. Check it in the main hall’s Settings.' : 'Cannot reach the main hall. Check the address and the network.'); if (r && r.status === 403) return; await new Promise(ok => setTimeout(ok, 4000)); }
}
let missing = false;
async function devices() { // a missing camera must not stop the sound, or the picture coming in
  const got = []; missing = false; const get = async c => { try { got.push(...(await navigator.mediaDevices.getUserMedia(c)).getTracks()); } catch (x) { missing = true; } };
  if (cfg.cam) await get({ video: { deviceId: { exact: cfg.cam }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  if (cfg.mic) await get({ audio: { deviceId: { exact: cfg.mic }, echoCancellation: cfg.echo, noiseSuppression: false, autoGainControl: false } });
  if (local) local.getTracks().forEach(t => t.stop()); local = got.length ? new MediaStream(got) : null; got.forEach(t => { t.onended = () => { missing = true; note('This hall’s ' + (t.kind === 'video' ? 'camera' : 'microphone') + ' was unplugged'); }; });
}
