const s = new Screen(document.getElementById('s'), { audio: true, onStatus: x => api.send('media-status', x) });
api.on('frame', f => s.apply(f)); api.on('media-cmd', c => s.command(c)); api.send('ready');
// The second hall's camera arrives from the operator window over a local connection.
let pc = null, ice = []; const warm = document.createElement('video'); warm.muted = true; // keeps the picture decoded before it is shown
api.on('room-rtc', async m => {
  if (m.type === 'bye') { if (pc) pc.close(); pc = null; s.setLive(null); warm.srcObject = null; return; }
  if (m.type === 'ice') { if (pc && pc.remoteDescription) pc.addIceCandidate(m.ice).catch(() => {}); else ice.push(m.ice); return; }
  if (m.type !== 'offer') return;
  if (pc) pc.close(); const p = pc = new RTCPeerConnection(); ice = [];
  p.ontrack = t => { t.receiver.jitterBufferTarget = 40; if (s.live !== t.streams[0]) { s.setLive(t.streams[0]); warm.srcObject = t.streams[0]; warm.play().catch(() => {}); } };
  p.onicecandidate = c => c.candidate && api.send('room-rtc', { type: 'ice', ice: c.candidate.toJSON() });
  await p.setRemoteDescription({ type: 'offer', sdp: m.sdp }); await p.setLocalDescription(); api.send('room-rtc', { type: 'answer', sdp: p.localDescription.sdp }); for (const i of ice.splice(0)) p.addIceCandidate(i).catch(() => {});
});
api.send('room-rtc', { type: 'hello' });
