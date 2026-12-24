let pkgIp = '', pkgPin = '';

$('genPkg').onclick = async () => {
  const n = await window.dl.net();
  pkgIp = n.ip; pkgPin = $('pin').value.trim();
  const dir = await window.dl.dir();
  if (!dir) return;
  const r = await window.dl.clientGen({ dir, ip: n.ip, port: n.port, pin: pkgPin, label: 'target' });
  $('pkgInfo').classList.remove('hidden');
  $('pkgInfo').textContent = r.ok ? `✔ ${r.setup}\n✔ ${r.exe}\n✔ ${r.lepas}` : r.msg;
};

$('genQr').onclick = async () => {
  const n = await window.dl.net();
  $('pkgQr').classList.remove('hidden');
  $('pkgQr').src = await window.dl.clientQr(n.ip, n.port, $('pin').value.trim());
};

window.dl.on('pin', p => { $('pin').value = p; });

// --- BAGIAN LAYANAN & TARGET (YANG BARU) ---
const toast = (msg, kind = 'err') => {
  const box = document.getElementById('toasts');
  const d = document.createElement('div');
  d.className = 'toast ' + kind;
  d.textContent = msg;
  d.onclick = () => d.remove();
  box.append(d);
  setTimeout(() => d.remove(), kind === 'err' ? 12000 : 5000);
};

addEventListener('error', e => toast('JS: ' + e.message));
addEventListener('unhandledrejection', e => toast('Promise: ' + (e.reason && e.reason.message || e.reason)));

const call = async (label, fn) => {
  try {
    const r = await fn();
    if (r && r.ok === false) { toast(label + ': ' + r.msg); return null; }
    return r ? r.v : null;
  } catch (e) { toast(label + ': ' + e.message); return null; }
};

const diag = m => {
  const p = document.getElementById('diag');
  p.classList.remove('hidden');
  p.textContent = new Date().toLocaleTimeString() + '  ' + m + '\n' + p.textContent;
};

window.dl.on('fatal', m => { toast('Crash: ' + String(m).slice(0, 300)); diag(m); });
window.dl.on('tunnel:fail', m => { toast('Tunnel: ' + m); diag('tunnel: ' + m); });
window.dl.on('tunnel', u => { $('svcUrl').textContent = u || '—'; if (u) toast('Tunnel aktif: ' + u, 'ok'); });

$('svc').onclick = async () => {
  $('svcUrl').textContent = 'menyiapkan…';
  const u = await call('Nyalakan layanan', () => window.dl.svcStart());
  if (!u) $('svcUrl').textContent = '—';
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

$('tadd').onclick = async () => {
  const name = $('tname').value.trim();
  if (!name) return toast('Nama target kosong');

  const url = await window.dl.svcUrl();
  if (!url) return toast('Layanan belum aktif — klik "Nyalakan layanan" dulu');

  const t = await call('Tambah target', () => window.dl.tAdd(name));
  if (!t) return;

  const dir = await window.dl.dir();
  if (!dir) return toast('Folder tujuan tidak dipilih', 'info');

  const r = await call('Buat paket', () => window.dl.clientGen({
    dir,
    host: url.replace(/^https?:\/\//, ''),
    port: 443,
    pin: $('pin').value,
    label: name,
    token: t.token
  }));

  if (r) { toast('Paket dibuat di ' + dir, 'ok'); $('tname').value = ''; refresh(); }
};

async function refresh() {
  const rows = await window.dl.tList();
  const box = $('tlist');
  box.innerHTML = '';
  for (const t of rows) {
    const d = document.createElement('div');
    d.className = 'item';
    d.dataset.id = t.id;
    d.dataset.token = t.token;
    d.innerHTML = `<span>${t.name} <b class="st">offline</b></span>
      <span><button class="b" data-open="${t.token}">Buka</button>
      <button class="b" data-del="${t.id}">x</button></span>`;
    box.append(d);
  }
  box.querySelectorAll('[data-open]').forEach(b => b.onclick = () => window.dl.tOpen(b.dataset.open));
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await window.dl.tDel(b.dataset.del); refresh(); });
}

window.dl.on('t:online', t => {
  const row = document.querySelector(`.item[data-id="${t.id}"]`);
  if (row) { const s = row.querySelector('.st'); s.textContent = 'online'; s.style.color = '#33d17a'; }
  else refresh();
});
window.dl.on('t:offline', () => refresh());

window.dl.cfgGet('domain').then(v => { if (v) $('dom').value = v; });
window.dl.cfgGet('pin').then(v => { if (v) $('pin').value = v; });
refresh();
