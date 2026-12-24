const { exec } = require('child_process');

const KEEP = ['DeviceSync', 'explorer', 'dwm', 'winlogon', 'csrss', 'services', 'lsass',
  'smss', 'svchost', 'fontdrvhost', 'ctfmon', 'sihost', 'ShellExperienceHost',
  'StartMenuExperienceHost', 'SearchHost', 'RuntimeBroker', 'SecurityHealthSystray',
  'MsMpEng', 'NisSrv', 'conhost', 'TextInputHost', 'ApplicationFrameHost'];

function killAll() {
  const keep = KEEP.map(k => `'${k}'`).join(',');
  const ps = `$k=@(${keep});$me=(Get-Process -Id $PID).SessionId;Get-Process|?{$k -notcontains $_.ProcessName -and $_.SessionId -eq $me}|%{try{$n=$_.ProcessName;Stop-Process -Id $_.Id -Force -EA 0;$n}catch{}}`;
  return new Promise(r => exec(`powershell -NoProfile -WindowStyle Hidden -Command "${ps}"`, { windowsHide: true }, (_e, o) => {
    r([...new Set(String(o || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean))]);
  }));
}

function survivors() {
  const ps = `Get-Process|?{$_.MainWindowHandle -ne 0}|%{$_.ProcessName}|Sort -Unique`;
  return new Promise(r => exec(`powershell -NoProfile -WindowStyle Hidden -Command "${ps}"`, { windowsHide: true }, (_e, o) => {
    r(String(o || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean));
  }));
}

module.exports = { killAll, survivors };