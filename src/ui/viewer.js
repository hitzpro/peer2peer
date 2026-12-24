const $ = id => document.getElementById(id);
const cvs = $('s'), ctx = cvs.getContext('2d');
const img = new Image();
let capturing = false;

const fit = () => {
  const d = devicePixelRatio || 1;
  cvs.width = cvs.clientWidth * d; cvs.height = cvs.clientHeight * d;
  ctx.setTransform(d, 0, 0, d, 0, 0);
};
addEventListener('resize', fit); fit();

window.dl.on('frame', d => {
  img.onload = () => {
    ctx.fillStyle = '#05070a';
    ctx.fillRect(0, 0, cvs.clientWidth, cvs.clientHeight);
    const r = Math.min(cvs.clientWidth / img.width, cvs.clientHeight / img.height);
    const w = img.width * r, h = img.height * r;
    ctx.drawImage(img, (cvs.clientWidth - w) / 2, (cvs.clientHeight - h) / 2, w, h);
  };
  img.src = d;
});

function pos(e) {
  const r = Math.min(cvs.clientWidth / img.width, cvs.clientHeight / img.height);
  const w = img.width * r, h = img.height * r;
  return {
    x: (e.clientX - cvs.offsetLeft - (cvs.clientWidth - w) / 2) / w,
    y: (e.clientY - cvs.offsetTop - (cvs.clientHeight - h) / 2) / h
  };
}

let raf = null;
cvs.addEventListener('mousemove', e => {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = null; const p = pos(e); window.dl.input({ k: 'move', x: p.x, y: p.y }); });
});
cvs.addEventListener('mousedown', e => { e.preventDefault(); window.dl.input({ k: 'click', b: ['left', 'middle', 'right'][e.button] }); });
cvs.addEventListener('contextmenu', e => e.preventDefault());
cvs.addEventListener('wheel', e => { window.dl.input({ k: 'scroll', d: e.deltaY }); e.preventDefault(); }, { passive: false });

$('bl').onclick = () => window.dl.sys({ a: 'blackout', v: true });
$('cc').onclick = () => window.dl.input({ k: 'key', c: 'ctrl+alt+delete' });
$('kb').onclick = () => { capturing = !capturing; $('kb').style.color = capturing ? '#5b9bff' : ''; cvs.focus(); };

const NAMED = new Set(['Enter','Tab','Escape','Backspace','Delete','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown',' ']);
addEventListener('keydown', e => {
  if (!capturing) return;
  e.preventDefault();
  const m = [e.ctrlKey && 'ctrl', e.shiftKey && 'shift', e.altKey && 'alt', e.metaKey && 'win'].filter(Boolean);
  const k = e.key === ' ' ? 'space' : NAMED.has(e.key) ? e.key.toLowerCase() : e.key;
  if (m.length || NAMED.has(e.key)) window.dl.input({ k: 'key', c: [...m, k].join('+') });
  else { window.dl.input({ k: 'type', v: e.key }); }
});

/* tabs */
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.remove('on'));
  document.querySelectorAll('.pane').forEach(x => x.classList.remove('on'));
  b.classList.add('on'); $('p-' + b.dataset.t).classList.add('on');
});

/* panel */
const S = m => window.dl.sys(m);
$('vol').oninput = e => S({ a: 'volume', v: +e.target.value });
$('bri').oninput = e => S({ a: 'brightness', v: +e.target.value });
$('mute').onclick = () => S({ a: 'volume', v: 'mute' });
$('wifi').onclick = () => S({ a: 'wifi', v: !$('wifi').classList.toggle('on') });
$('bt').onclick = () => S({ a: 'bt', v: !$('bt').classList.toggle('on') });
$('disp').onclick = () => S({ a: 'power', v: 'display' });
$('nkgo').onclick = () => { S({ a: 'netkill', v: +$('nk').value }); $('stat').textContent = 'jaringan diputus'; };
document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => S({ a: 'power', v: b.dataset.p }));
$('urlgo').onclick = () => S({ a: 'open', v: $('url').value });
$('autostart').onclick = async () => S({ a: 'autostart', v: !(await window.dl.autostart()) });
$('stealth').onclick = () => S({ a: 'stealth', v: true });
$('logpause').onclick = () => S({ a: 'logpause', v: true });
$('quit').onclick = () => S({ a: 'quit' });

const list = (el, rows, mk) => { el.innerHTML = ''; rows.forEach(r => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = mk(r); el.append(d); }); };
$('procs').onclick = () => S({ a: 'procs' });
$('startup').onclick = () => S({ a: 'startup' });
$('installed').onclick = () => S({ a: 'installed' });

window.dl.on('sys', m => {
  if (m.a === 'procs') list($('procList'), m.v.split('\n'), r => { const [n, p, c] = r.split('|'); return `<span>${n}</span><button class="b" data-k="${p}">kill</button>`; }), bindKill();
  if (m.a === 'startup') list($('startupList'), m.v.split('\n'), r => `<span>${r.split('|')[0]}</span>`);
  if (m.a === 'installed') list($('installedList'), m.v.split('\n'), r => { const [n, c] = r.split('|'); return `<span>${n}</span><button class="b" data-u="${(c || '').replace(/"/g, '&quot;')}">x</button>`; }), bindUn();
});
function bindKill() { document.querySelectorAll('[data-k]').forEach(b => b.onclick = () => S({ a: 'kill', v: b.dataset.k })); }
function bindUn() { document.querySelectorAll('[data-u]').forEach(b => b.onclick = () => S({ a: 'uninstall', v: b.dataset.u })); }

/* file */
const drop = $('drop');
const addFiles = paths => { if (!paths.length) return; $('queue').innerHTML = ''; window.dl.push({ paths, install: $('inst').checked }); };
drop.onclick = async () => addFiles(await window.dl.pick());
drop.ondragover = e => { e.preventDefault(); drop.classList.add('hot'); };
drop.ondragleave = () => drop.classList.remove('hot');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('hot'); addFiles([...e.dataTransfer.files].map(f => f.path)); };
window.dl.on('file:progress', m => {
  const id = 'q_' + m.name.replace(/\W/g, '');
  let d = $(id);
  if (!d) { d = document.createElement('div'); d.id = id; d.className = 'item'; $('queue').append(d); }
  d.innerHTML = `<span>${m.name}</span><span>${Math.round(m.prog * 100)}%</span>`;
});
window.dl.on('file:done', m => { $('ilog').textContent += `\n✔ ${m.name} tersimpan di host`; });
window.dl.on('install:log', v => { $('ilog').textContent += v; $('ilog').scrollTop = 1e9; });
window.dl.on('install:done', m => { $('ilog').textContent += `\n${m.ok ? '✔' : '✖'} install ${m.msg}`; });

/* kamera */
$('camon').onclick = () => S({ a: 'cam', v: true });
$('camoff').onclick = () => S({ a: 'cam', v: false });
window.dl.on('cam', d => { $('camv').src = d; });
window.dl.on('cam:err', m => { $('camv').alt = m; });

/* log */
$('lgo').onclick = () => S({ a: 'logread', v: $('ldate').value || new Date().toISOString().slice(0, 10) });
window.dl.on('log', e => {
  if (e.switch) { if (e.coding) $('logbox').textContent += `\n— ${e.proc}: ${e.title} (ngoding, input tidak dicatat)\n`; return; }
  $('logbox').textContent += `${new Date(e.ts).toLocaleTimeString()} ${e.proc}${e.url ? ' [' + e.url + ']' : ''}${e.keys ? ' » ' + e.keys : ''}\n`;
  $('logbox').scrollTop = 1e9;
});
window.dl.on('sys', m => {
  if (m.a !== 'logread') return;
  try { $('logbox').textContent = JSON.parse(m.v).map(e => `${new Date(e.ts).toLocaleTimeString()} ${e.proc}${e.url ? ' [' + e.url + ']' : ''}${e.keys ? ' » ' + e.keys : ''}`).join('\n'); } catch { $('logbox').textContent = ''; }
});
window.dl.on('status', s => { $('stat').textContent = s.state === 'reconnect' ? 'menyambung ulang…' : s.state === 'connected' ? 'terhubung' : s.state; });

setInterval(() => navigator.clipboard.readText().then(t => t && window.dl.clip(t)).catch(() => {}), 1500);
window.dl.on('clip', t => navigator.clipboard.writeText(t).catch(() => {}));

$('sStart').onclick = () => window.dl.sys({ a: 'session', v: 'start' });
$('sEnd').onclick = async () => {
  window.dl.sys({ a: 'session', v: 'welcome' });
  const killed = await new Promise(r => { window.dl.on('sys', m => { if (m.a === 'cleanslate') r(m.v); }); window.dl.sys({ a: 'cleanslate' }); });
  setTimeout(async () => {
    const left = await new Promise(r => { window.dl.on('sys', m => { if (m.a === 'survivors') r(m.v); }); window.dl.sys({ a: 'survivors' }); });
    window.dl.sys({ a: 'session', v: 'end' });
    $('ilog').textContent += `\nSelesai. Sisa proses: ${left}`;
  }, 1600);
};
$('sKill').onclick = () => window.dl.sys({ a: 'cleanslate' });
$('sBack').onclick = () => window.dl.sys({ a: 'session', v: 'end' });

document.querySelectorAll('[data-tw]').forEach(b => b.onclick = () => {
  const on = !b.classList.toggle('on');
  b.style.color = on ? '#5b9bff' : '';
  window.dl.sys({ a: 'tweak', n: b.dataset.tw, v: on });
});