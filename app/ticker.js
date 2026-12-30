let t; onmessage = e => { clearInterval(t); if (e.data) t = setInterval(() => postMessage(0), 1000 / e.data); };
