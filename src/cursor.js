const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

let proc = null, file = null;
let state = { lock: true, hide: true, x: 0, y: 0 };

const SCRIPT = f => `
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -Namespace DL -Name Cur -MemberDefinition @'
[DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
[DllImport("user32.dll")] public static extern int ShowCursor(bool b);
'@
$f = '${f.replace(/\\/g, '\\\\')}'
$hidden = $false
while ($true) {
  try {
    $c = Get-Content -LiteralPath $f -Raw | ConvertFrom-Json
    if ($c.hide -and -not $hidden) { 1..20 | ForEach-Object { [DL.Cur]::ShowCursor($false) | Out-Null }; $hidden = $true }
    elseif (-not $c.hide -and $hidden) { 1..20 | ForEach-Object { [DL.Cur]::ShowCursor($true) | Out-Null }; $hidden = $false }
    if ($c.lock) { [DL.Cur]::SetCursorPos([int]$c.x, [int]$c.y) | Out-Null }
  } catch {}
  Start-Sleep -Milliseconds 15
}
`;

const write = () => { try { fs.writeFileSync(file, JSON.stringify(state)); } catch {} };

function start() {
  const old = proc;
  if (old) { try { old.kill(); } catch {} proc = null; }
  const dir = os.tmpdir();
  file = path.join(dir, 'dl-cursor.json');
  const script = path.join(dir, 'dl-cursor.ps1');
  state = { lock: true, hide: true, x: state.x, y: state.y };
  write();
  try { fs.writeFileSync(script, SCRIPT(file), 'utf8'); } catch { return; }
  const p = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script],
    { windowsHide: true, detached: true, stdio: 'ignore' });
  p.unref();
  p.on('exit', () => { if (proc === p) proc = null; });
  proc = p;
}

function point(x, y) {
  if (!proc) return;
  state.x = Math.round(x); state.y = Math.round(y);
  write();
}

function stop() {
  const p = proc;
  proc = null;
  if (!p) return;
  state.lock = false; state.hide = false;
  write();
  setTimeout(() => { try { p.kill(); } catch {} }, 150);
}

module.exports = { start, point, stop };