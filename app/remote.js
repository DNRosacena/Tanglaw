const $ = i => document.getElementById(i); let f = null;
function draw() {
  const n = f?.nav || { slides: [], items: [] };
  $('items').replaceChildren(...(n.items.length ? n.items : ['The service is empty']).map((t, i) => { const o = new Option(t, i); return o; })); $('items').selectedIndex = n.itemIdx ?? -1;
  $('list').replaceChildren(...n.slides.map((s, i) => { const b = document.createElement('button'), l = document.createElement('small'); l.textContent = s.label || ''; b.append(l, s.text); b.classList.toggle('on', i === n.idx); b.onclick = () => Link.cmd('slide', i); return b; }));
  document.querySelector('#list .on')?.scrollIntoView({ block: 'center' }); document.querySelectorAll('.mode').forEach(b => b.classList.toggle('on', f?.mode === b.dataset.m));
}
$('items').onchange = e => Link.cmd('item', +e.target.value); $('next').onclick = () => Link.cmd('next'); $('prev').onclick = () => Link.cmd('prev');
document.querySelectorAll('.mode').forEach(b => b.onclick = () => Link.cmd('mode', b.dataset.m)); Link.listen(x => { f = x; draw(); }, ok => $('off').hidden = ok);
