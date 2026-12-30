// Receives frames inside the app, or over the network on a phone or tablet.
const Link = (() => {
  if (window.api) return { listen: fn => { api.on('frame', fn); api.send('ready'); }, cmd: () => {} };
  const key = encodeURIComponent(new URLSearchParams(location.search).get('key') || '');
  return {
    listen(fn, status = () => {}) { const es = new EventSource('/events?key=' + key); es.onmessage = e => fn(JSON.parse(e.data)); es.onopen = () => status(true); es.onerror = () => status(false); },
    cmd: (d, value) => fetch('/cmd?key=' + key, { method: 'POST', body: JSON.stringify({ do: d, value }) }).then(r => r.ok, () => false)
  };
})();
