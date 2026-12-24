const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const sys = (a, v) => window.dl.sys({ a, v });

const CD = { blk: 1600, rst: 9000, cam: 2200, cur: 1200 };
const state = { blk: false, cam: false, cur: false };
const locked = new Map();
const img = $('screen');
let picked = [];

const toast = (msg, kind = 'err') => {
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  d.textContent = msg;
  d.onclick = () => d.remove();
  $('toasts').append(d);
  setTimeout(() => d.remove(), 4000);
};

function gate(btn) {
  if (locked.has(btn.id)) return false;
  const ms = CD[btn.id] || 1200;
  const label = btn.dataset.label;
  let left = Math.ceil(ms / 1000);
  locked.set(btn.id, true);
  btn.disabled = true;
  const paint = () => { btn.textContent = left > 0 ? `${label} · ${left}` : label; };
  paint();
  const t = setInterval(() => {
    left--;
    paint();
    if (left <= 0) { clearInterval(t); btn.disabled = false; locked.delete(btn.id); }
  }, 1000);
  return true;
}

const mark = (btn, on) => btn.classList.toggle('on', !!on);

/* ---------- layar ---------- */
window.dl.on('frame', d => { if (d) img.src = d; });

/* ---------- status ---------- */
window.dl.on('status', s => {
  const dot = $('st');
  dot.className = 'dot' + (s.state === 'connected' ? ' on' : s.state === 'error' ? ' bad' : '');
  $('who').textContent =
    s.state === 'connected' ? 'terhubung' + (s.name ? ' · ' + s.name : '') :
    s.state === 'reconnect' ? 'menyambung ulang…' :
    s.state === 'error' ? (s.msg || 'gagal') : 'idle';
  if (s.state === 'error') toast(s.msg || 'gagal');
});

/* ---------- keluaran ---------- */
const line = t => {
  const p = $('out');
  p.textContent = (t + '\n' + p.textContent).slice(0, 8000);
};
window.dl.on('sys', m => line(`[${m.a}] ${typeof m.v === 'string' ? m.v : JSON.stringify(m.v)}`));
window.dl.on('log', e => line('log: ' + e));
window.dl.on('install:log', v => line('install: ' + v));
window.dl.on('install:done', m => line('install selesai: ' + (m.ok ? 'ok' : m.msg)));
window.dl.on('file:progress', p => line(`kirim ${p.name} ${p.prog}%`));
window.dl.on('file:done', m => line('file masuk: ' + m.name));
window.dl.on('file:error', m => line('file gagal: ' + m.name + ' — ' + m.msg));
window.dl.on('fatal', m => line('crash: ' + m));

/* ---------- clipboard masuk ---------- */
window.dl.on('clip', v => { $('clipIn').value = v; line('clipboard target: ' + v); });
$('clipSend').onclick = () => { const v = $('clipIn').value; if (v) window.dl.clip(v); };

/* ---------- input ---------- */
const norm = e => {
  const r = img.getBoundingClientRect();
  const nw = img.naturalWidth || 1280, nh = img.naturalHeight || 720;
  const s = Math.min(r.width / nw, r.height / nh);
  const w = nw * s, h = nh * s;
  const ox = r.left + (r.width - w) / 2, oy = r.top + (r.height - h) / 2;
  return {
    x: Math.min(1, Math.max(0, (e.clientX - ox) / w)),
    y: Math.min(1, Math.max(0, (e.clientY - oy) / h))
  };
};

let pend = null, busy = false;
$('stage').addEventListener('mousemove', e => {
  pend = norm(e);
  if (busy) return;
  busy = true;
  requestAnimationFrame(() => { busy = false; if (pend) window.dl.input({ k: 'move', ...pend }); });
});
$('stage').addEventListener('mousedown', e => {
  e.preventDefault();
  const p = norm(e);
  window.dl.input({ k: 'move', ...p });
  window.dl.input({ k: 'click', b: e.button });
});
$('stage').addEventListener('contextmenu', e => e.preventDefault());
$('stage').addEventListener('wheel', e => {
  e.preventDefault();
  window.dl.input({ k: 'scroll', d: e.deltaY > 0 ? -1 : 1 });
}, { passive: false });

const KEYS = {
  Enter: 'Enter', Backspace: 'Backspace', Tab: 'Tab', Escape: 'Escape', Delete: 'Delete',
  ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  F1: 'F1', F2: 'F2', F3: 'F3', F4: 'F4', F5: 'F5', F6: 'F6',
  F7: 'F7', F8: 'F8', F9: 'F9', F10: 'F10', F11: 'F11', F12: 'F12'
};

addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.ctrlKey && e.key.toLowerCase() === 'v') return;
  if (KEYS[e.key]) { e.preventDefault(); window.dl.input({ k: 'key', c: KEYS[e.key] }); return; }
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey) { e.preventDefault(); window.dl.input({ k: 'type', v: e.key }); }
});

addEventListener('paste', e => {
  const v = (e.clipboardData || window.clipboardData).getData('text');
  if (v) window.dl.clip(v);
});

/* ---------- toolbar ---------- */
$('cur').onclick = () => {
  if (!gate($('cur'))) return;
  state.cur = !state.cur;
  mark($('cur'), state.cur);
  sys('cursorlock', state.cur ? 1 : 0);
};

$('blk').onclick = () => {
  if (!gate($('blk'))) return;
  state.blk = !state.blk;
  mark($('blk'), state.blk);
  sys('blackout', state.blk ? 1 : 0);
  toast(state.blk ? 'Layar target dihitamkan' : 'Layar target normal', 'info');
};

$('rst').onclick = async () => {
  if (!gate($('rst'))) return;
  const wasBlack = state.blk;
  if (!wasBlack) { state.blk = true; mark($('blk'), true); sys('blackout', 1); await wait(400); }
  sys('restart', 1);
  line('restart palsu dimulai');
  await wait(7000);
  sys('restart', 0);
  if (!wasBlack) { await wait(600); state.blk = false; mark($('blk'), false); sys('blackout', 0); }
  line('restart palsu selesai');
};

$('cam').onclick = () => {
  if (!gate($('cam'))) return;
  state.cam = !state.cam;
  mark($('cam'), state.cam);
  sys('cam', state.cam ? 1 : 0);
  $('camNote').textContent = state.cam ? 'menyambung…' : 'nonaktif';
  if (!state.cam) $('camImg').removeAttribute('src');
};

window.dl.on('cam', d => { $('camImg').src = d; $('camNote').textContent = 'aktif'; });
window.dl.on('cam:ok', () => { $('camNote').textContent = 'aktif'; });
window.dl.on('cam:err', v => { $('camNote').textContent = v; toast('Kamera: ' + v); });

const panes = { cam: 'paneCam', fil: 'paneFil', set: 'paneSet' };
for (const k of Object.keys(panes)) {
  $(k).onclick = () => {
    const open = $('side').classList.toggle('open', true);
    for (const [id, pane] of Object.entries(panes)) $(pane).classList.toggle('open', id === k);
    $(panes[k]).classList.add('open');
    void open;
  };
}

/* ---------- file ---------- */
$('pick').onclick = async () => {
  picked = (await window.dl.pick()) || [];
  $('pickList').textContent = picked.length ? picked.map(p => p.split(/[\\/]/).pop()).join(', ') : 'belum ada file dipilih';
};
$('push').onclick = async () => {
  if (!picked.length) return toast('Belum ada file dipilih');
  $('push').disabled = true;
  const r = await window.dl.push({ paths: picked, install: $('doInstall').checked });
  $('push').disabled = false;
  if (r && r.length) { toast(r.length + ' file terkirim', 'ok'); picked = []; $('pickList').textContent = 'belum ada file dipilih'; }
};

/* ---------- panel sistem ---------- */
document.querySelectorAll('[data-sys]').forEach(b => {
  b.onclick = () => sys(b.dataset.sys, b.dataset.v);
});

$('back').onclick = () => { window.dl.stop(); window.dl.panel(); };

line('sesi dibuka');