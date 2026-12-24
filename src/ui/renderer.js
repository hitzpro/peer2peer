let pkgIp = '', pkgPin = '';
$('atokSave').onclick = async () => { await window.dl.cfgSet('authtoken', $('atok').value.trim()); $('svc').click(); };
window.dl.cfgGet('pin').then(p => { if (p) $('pin').value = p; });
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
$('svc').onclick = async () => { $('svcUrl').textContent = await window.dl.svcStart() || 'menunggu…'; };
$('domSave').onclick = async () => { await window.dl.cfgSet('domain', $('dom').value.trim()); $('svc').click(); };
$('tadd').onclick = async () => {
  const name = $('tname').value.trim() || 'target';
  const t = await window.dl.tAdd(name);
  const dir = await window.dl.dir(); if (!dir) return;
  const url = await window.dl.svcUrl();
  if (!url) return alert('Nyalakan layanan dulu.');
  const r = await window.dl.clientGen({ dir, host: url.replace(/^https?:\/\//, ''), port: 443, pin: $('pin').value, label: name, token: t.token });
  alert(r.ok ? 'Paket dibuat di ' + dir : r.msg);
};
async function refresh() {
  const rows = await window.dl.tList();
  $('tlist').innerHTML = '';
  for (const t of rows) {
    const d = document.createElement('div');
    d.className = 'item';
    d.innerHTML = `<span>${t.name} <b class="st">offline</b></span>
      <button class="b" data-open="${t.token}">Buka</button><button class="b" data-del="${t.id}">x</button>`;
    $('tlist').append(d);
  }
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => window.dl.tOpen(b.dataset.open));
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { await window.dl.tDel(b.dataset.del); refresh(); });
}
refresh();
window.dl.on('t:online', t => { const b = document.querySelector(`[data-open="${t.id}"]`); if (b) b.parentElement.querySelector('.st').textContent = 'online'; });
window.dl.on('t:offline', () => refresh());