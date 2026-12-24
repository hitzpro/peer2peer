const { exec, spawn } = require('child_process');
const os = require('os');

const W = process.platform === 'win32', M = process.platform === 'darwin';

function run(cmd, shell) { return new Promise(r => exec(cmd, { windowsHide: true, maxBuffer: 1 << 22, shell: shell !== false }, (e, o, s) => r((o || '') + (s || '')))); }
const detach = (cmd) => spawn(cmd, { shell: true, detached: true, stdio: 'ignore', windowsHide: true }).unref();

function ps(script) {
  return run(`powershell -NoProfile -NonInteractive -WindowStyle Hidden -Command "${script.replace(/"/g, '\\"')}"`);
}

async function volume(v) {
  if (W) {
    if (v === 'mute') return ps('$w=New-Object -ComObject WScript.Shell;$w.SendKeys([char]173)');
    return ps(`$o=New-Object -ComObject WScript.Shell;1..50|%{$o.SendKeys([char]174)};1..${Math.round(v / 2)}|%{$o.SendKeys([char]175)}`);
  }
  if (M) return run(`osascript -e 'set volume output volume ${v}'`);
  return run(`amixer -q sset Master ${v}%`);
}

async function brightness(v) {
  if (W) return ps(`(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1,${v})`);
  if (M) return run(`osascript -e 'tell application "System Events" to set brightness of first display to ${(v / 100).toFixed(2)}'`);
  return run(`xrandr --output $(xrandr | grep " connected" | head -1 | cut -d" " -f1) --brightness ${(v / 100).toFixed(2)}`);
}

async function wifi(on) {
  if (W) return ps(`(Get-NetAdapter | ? {$_.PhysicalMediaType -match "802.11"}).Name | % { ${on ? 'Enable' : 'Disable'}-NetAdapter -Name $_ -Confirm:$false }`);
  if (M) { const i = 'en0'; return run(`networksetup -setairportpower ${i} ${on ? 'on' : 'off'}`); }
  return run(`nmcli radio wifi ${on ? 'on' : 'off'}`);
}

async function bluetooth(on) {
  if (W) return ps(`Get-PnpDevice -Class Bluetooth | % { ${on ? 'Enable' : 'Disable'}-PnpDevice -InstanceId $_.InstanceId -Confirm:$false }`);
  if (M) return run(`blueutil -p ${on ? 1 : 0}`);
  return run(`rfkill ${on ? 'unblock' : 'block'} bluetooth`);
}

// matikan jaringan lalu nyalakan lagi setelah N detik (proses terpisah agar tetap hidup)
function killNet(seconds = 25) {
  const s = Math.max(5, Math.min(600, seconds));
  if (W) {
    detach(`powershell -NoProfile -WindowStyle Hidden -Command "$a=(Get-NetAdapter|?{$_.Status -eq 'Up'}|select -First 1).Name;Disable-NetAdapter -Name $a -Confirm:$false;Start-Sleep ${s};Enable-NetAdapter -Name $a -Confirm:$false"`);
  } else if (M) {
    detach(`sh -c 'networksetup -setairportpower en0 off; sleep ${s}; networksetup -setairportpower en0 on'`);
  } else {
    detach(`sh -c 'nmcli networking off; sleep ${s}; nmcli networking on'`);
  }
  return s;
}

function power(a) {
  if (a === 'lock') return W ? run('rundll32.exe user32.dll,LockWorkStation') : M ? run(`osascript -e 'tell application "System Events" to keystroke "q" using {command down, control down}'`) : run('loginctl lock-session');
  if (a === 'sleep') return W ? run('rundll32.exe powrprof.dll,SetSuspendState 0,1,0') : M ? run('pmset sleepnow') : run('systemctl suspend');
  if (a === 'restart') return W ? run('shutdown /r /t 0') : M ? run('osascript -e \'tell app "System Events" to restart\'') : run('shutdown -r now');
  if (a === 'shutdown') return W ? run('shutdown /s /t 0') : M ? run('osascript -e \'tell app "System Events" to shut down\'') : run('shutdown -h now');
  if (a === 'display') return W ? ps('(Add-Type -MemberDefinition \'[DllImport("user32.dll")]public static extern int SendMessage(int h,int m,int w,int l);\' -Name D -Namespace W -PassThru)::SendMessage(0xffff,0x0112,0xF170,2)') : M ? run('pmset displaysleepnow') : run('xset dpms force off');
}

async function processes() {
  if (W) return (await ps('Get-Process | Sort CPU -Desc | Select -First 40 | % { "$($_.ProcessName)|$($_.Id)|$([math]::Round($_.CPU,1))" }')).split('\n').filter(Boolean);
  return (await run(`ps -eo comm,%cpu,pid --sort=-%cpu | head -40 | tail -39`)).split('\n').filter(Boolean).map(l => { const [c, p, i] = l.trim().split(/\s+/); return `${c}|${i}|${p}`; });
}

async function startup() {
  if (W) return (await ps('Get-CimInstance Win32_StartupCommand | % { "$($_.Name)|$($_.Command)" }')).split('\n').filter(Boolean);
  return [];
}

async function installed() {
  if (W) return (await ps('Get-ItemProperty HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*,HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\* -EA 0 | ? DisplayName | % { "$($_.DisplayName)|$($_.UninstallString)" }')).split('\n').filter(Boolean);
  return [];
}

function uninstall(cmd) { if (cmd) detach(cmd); }

function openUrl(u) { if (/^https?:/.test(u)) detach(W ? `start "" "${u}"` : M ? `open "${u}"` : `xdg-open "${u}"`); }

module.exports = { volume, brightness, wifi, bluetooth, killNet, power, processes, startup, installed, uninstall, openUrl };