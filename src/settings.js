const fs = require('fs'); const path = require('path'); const { app } = require('electron');
const f = () => path.join(app.getPath('userData'), 'settings.json');
const load = () => { try { return JSON.parse(fs.readFileSync(f(), 'utf8')); } catch { return {}; } };
const get = k => load()[k];
const set = (k, v) => { const d = load(); d[k] = v; fs.writeFileSync(f(), JSON.stringify(d, null, 2)); };
module.exports = { get, set };