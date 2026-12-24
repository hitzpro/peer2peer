const os = require('os');
function ip() {
  for (const l of Object.values(os.networkInterfaces()))
    for (const i of l || []) if (i.family === 'IPv4' && !i.internal) return i.address;
  return '127.0.0.1';
}
module.exports = { ip };