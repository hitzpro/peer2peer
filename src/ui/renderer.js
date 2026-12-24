const $ = id => document.getElementById(id);

const toast = (msg, kind = 'err') => {
  const box = $('toasts');
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  d.textContent = msg;
  d.onclick = () => d.remove();
  box.append(d);
  setTimeout(() => d.remove(), kind === 'err' ? 12000 : 5000);
};

addEventListener('error', e => toast('JS: ' + e.message));
addEventListener('unhandledrejection', e => toast('Promise: ' + ((e.reason && e.reason.message) || e.reason)));

const call = async (label, fn) => {
  try {
    const r = await fn();
    if (r && r.ok === false) { toast(label + ': ' + r.msg); return null; }
    return r ? (r.v !== undefined ? r.v : r) : null;
  } catch (e) { toast(label + ': ' + e.message); return null; }
};

const diag = m => {
  const p = $('diag');
  p.classList.remove('hidden');
  p.textContent = new Date().toLocaleTimeString() + '  ' + m + '\n' + p.textContent;
};
const badge = (t, cls) => { const b = $('badge'); b.textContent = t; b.className = 'badge ' + cls; };

/* ---- event dari main ---- */
window.dl.on('fatal', m => { toast('Crash: ' + String(m).slice(0, 300)); diag(m); });
window.dl.on('tunnel:fail', m => { toast('Tunnel: ' + m); diag('tunnel: ' + m); });
window.dl.on('tunnel', u => { $('svcUrl').textContent = u || '—'; if (u) toast('Tunnel aktif: ' + u, 'ok'); });
window.dl.on('pin', p => { $('pin').value = p; });
window.dl.on('log', t => { $('log').textContent = t; });
window.dl.on('host:ready', h => {
  $('hostInfo').classList.remove('hidden');
  $('hostInfo').textContent = `IP: ${h.ip}\nPort: ${h.port}\nPIN: ${h.pin}`;
  badge('host aktif', 'connected');
});
window.dl.on('status', s => {
  if (s.state === 'connected') { badge('terhubung', 'connected'); $('log').textContent = 'peer: ' + (s.name || s.peer || ''); }
  else if (s.state === 'error') { badge('error', 'error'); toast(s.msg || 'gagal'); }
  else if (s.state === 'reconnect') badge('reconnect', 'idle');
  else badge('idle', 'idle');
});
window.dl.on('file:progress', p => { $('log').textContent = `kirim ${p.name} ${p.prog}%`; });

/* ---- layanan & target ---- */
$('svc').onclick = async () => {
  const btn = $('svc');
  btn.disabled = true;
  $('svcUrl').textContent = 'menyiapkan… (bisa sampai 30 detik)';
  const u = await call('Nyalakan layanan', () => window.dl.svcStart());
  btn.disabled = false;
  $('svcUrl').textContent = u || 'gagal — lihat toast';
};

$('domSave').onclick = async () => {
  const v = $('dom').value.trim();
  if (!v) return toast('Domain kosong');
  await call('Simpan domain', () => window.dl.cfgSet('domain', v));
  toast('Domain disimpan', 'ok');
};

$('atokSave').onclick = async () => {
  const v = $('atok').value.trim();
  if (!v) return toast('Authtoken kosong');
  await call('Simpan token', () => window.dl.cfgSet('authtoken', v));
  toast('Token disimpan', 'ok');
};

$('genPkg').onclick = async () => {
  const n = await window.dl.net();
  const dir = await window.dl.dir();
  if (!dir) return;
  const r = await window.dl.clientGen({ dir, ip: n.ip, port: n.port, pin: $('pin').value.trim(), label: 'target' });
  $('pkgInfo').classList.remove('hidden');
  $('pkgInfo').textContent = r.ok ? `OK: ${r.setup}\nOK: ${r.exe}\nOK: ${r.lepas}` : r.msg;
};

$('genQr').onclick = async () => {
  const n = await window.dl.net();
  $('pkgQr').classList.remove('hidden');
  $('pkgQr').src = await window.dl.clientQr(n.ip, n.port, $('pin').value.trim());
};

const online = new Set();
const renderRow = (t, isOn) => `<span>${t.name} <b class="st" style="color:${isOn ? '#33d17a' : ''}">${isOn ? 'online' : 'offline'}</b></span>`;

$('tadd').onclick = async () => {
  const name = $('tname').value.trim();
  if (!name) return toast('Nama target kosong');
  const url = await window.dl.svcUrl();
  if (!url) return toast('Layanan belum aktif — klik "Nyalakan layanan" dulu');
  const t = await call('Tambah target', () => window.dl.tAdd(name));
  if (!t) return;
  if (t.pin) $('pin').value = t.pin;
  const dir = await window.dl.dir();
  if (!dir) return toast('Folder tujuan tidak dipilih', 'info');
  const r = await call('Buat paket', () => window.dl.clientGen({
    dir, host: url.replace(/^https?:\/\//, ''), port: 443, label: name, token: t.token
  }));
  if (r) { toast('Paket dibuat di ' + dir, 'ok'); $('tname').value = ''; refresh(); }
};

async function syncStatus() {
  if (!window.dl.tStat) return;
  const arr = await window.dl.tStat();
  if (!Array.isArray(arr)) return;
  online.clear();
  arr.forEach(t => online.add(t));
  document.querySelectorAll('.item').forEach(row => {
    const tok = row.querySelector('[data-open]')?.dataset.open;
    const st = row.querySelector('.st');
    if (!st) return;
    const on = tok && online.has(tok);
    st.textContent = on ? 'online' : 'offline';
    st.style.color = on ? '#33d17a' : '';
  });
}

async function refresh() {
  const rows = await window.dl.tList();
  const box = $('tlist');
  box.innerHTML = '';
  for (const t of rows) {
    const d = document.createElement('div');
    d.className = 'item';
    d.dataset.id = t.id;
    d.innerHTML = renderRow(t, online.has(t.token)) + `
      <span><button class="b" data-open="${t.token}">Buka</button>
      <button class="b" data-del="${t.id}">x</button></span>`;
    box.append(d);
  }
  box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => window.dl.tOpen(b.dataset.open));
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await window.dl.tDel(b.dataset.del); refresh(); });
  syncStatus();
}

window.dl.on('t:online', t => { online.add(t.token); refresh(); });
window.dl.on('t:offline', tok => { if (tok) online.delete(tok); syncStatus(); });
window.dl.on('t:unpaired', () => syncStatus());

/* ---- host / kontroler ---- */
$('gen').onclick = () => { $('pin').value = String(Math.floor(100000 + Math.random() * 900000)); };

$('startHost').onclick = () => {
  const p = $('pin').value.trim();
  if (!/^\d{6}$/.test(p)) return toast('PIN harus 6 digit');
  window.dl.hostStart(p);
};

$('stop').onclick = () => { window.dl.stop(); badge('idle', 'idle'); };

$('startCtl').onclick = () => {
  const h = $('host').value.trim(), p = $('pin2').value.trim();
  if (!h || !p) return toast('IP dan PIN wajib diisi');
  window.dl.controlStart(h, p);
};

$('autoStart').onchange = e => window.dl.cfgSet('autostart', e.target.checked);
$('silentStart').onchange = e => window.dl.cfgSet('silent', e.target.checked);

window.dl.cfgGet('domain').then(v => { if (v) $('dom').value = v; });
window.dl.cfgGet('pin').then(v => { if (v) $('pin').value = v; });
refresh();
setInterval(syncStatus, 3000);