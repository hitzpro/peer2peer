const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

const file = () => path.join(app.getPath('userData'), 'targets.json');
const load = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return { adminKey: null, list: [] }; } };
const save = d => fs.writeFileSync(file(), JSON.stringify(d, null, 2));

function adminKey() {
  const d = load();
  if (!d.adminKey) { d.adminKey = crypto.randomBytes(24).toString('hex'); save(d); }
  return d.adminKey;
}
function add(name) {
  const d = load();
  const t = { id: crypto.randomBytes(8).toString('hex'), token: crypto.randomBytes(24).toString('hex'), name, created: Date.now() };
  d.list.push(t); save(d); return t;
}
const list = () => load().list;
const byToken = tok => load().list.find(x => x.token === tok);
function remove(id) { const d = load(); d.list = d.list.filter(x => x.id !== id); save(d); }

module.exports = { adminKey, add, list, byToken, remove };