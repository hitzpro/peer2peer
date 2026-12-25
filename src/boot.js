const fs = require('fs');
const path = require('path');
const f = path.join(__dirname, '..', 'boot.log');
const log = (...a) => { try { fs.appendFileSync(f, a.join(' ') + '\n'); } catch {} };

log('START', process.argv.join(' '));
process.on('uncaughtException', e => { log('CRASH', e.stack); process.exit(1); });
process.on('unhandledRejection', e => { log('REJECT', (e && (e.stack || e.message)) || e); });

try {
  require(process.argv.includes('--agent') ? './agent/main' : './main');
  log('REQUIRE OK');
} catch (e) {
  log('REQUIRE FAIL', e.stack);
  process.exit(1);
}