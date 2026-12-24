const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const QR = require('qrcode');

function bundled() {
  const packed = path.join(process.resourcesPath || '', 'apk', 'duarlink-agent.apk');
  if (fs.existsSync(packed)) return packed;
  return path.join(__dirname, '..', 'build', 'apk', 'duarlink-agent.apk');
}

function payload(ip, port, pin) {
  return `DUAR|${ip}|${port}|${pin}`;
}

async function qr(text) {
  return QR.toDataURL(text, { margin: 1, width: 320, color: { dark: '#0b0d11', light: '#ffffff' } });
}

async function generate(dir, ip, port, pin, label) {
  const src = bundled();
  if (!fs.existsSync(src)) return { ok: false, msg: 'APK agen tidak ada di build. Jalankan job "android" di CI dulu.' };
  const slug = (label || 'target').replace(/[^\w-]/g, '_');
  const dest = path.join(dir, `DuarLink-${slug}.apk`);
  fs.copyFileSync(src, dest);
  const p = payload(ip, port, pin);
  fs.writeFileSync(dest.replace(/\.apk$/, '.duar.txt'), p + '\n');
  return { ok: true, apk: dest, payload: p, qr: await qr(p) };
}

module.exports = { generate, bundled, payload };