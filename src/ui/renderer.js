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