const { spawn } = require('child_process');
const p = spawn('node_modules/electron/dist/electron.exe', ['.'], {
  stdio: ['ignore', 'pipe', 'pipe']
});
p.stdout.on('data', d => process.stdout.write('[out] ' + d));
p.stderr.on('data', d => process.stdout.write('[err] ' + d));
p.on('exit', c => console.log('EXIT', c));