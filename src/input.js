const { exec } = require('child_process');

const PLATFORM = process.platform;
const isMac = PLATFORM === 'darwin';
const isWin = PLATFORM === 'win32';

let lastMove = 0;

function run(cmd) {
  exec(cmd, { windowsHide: true, maxBuffer: 1 << 20 }, () => {});
}

function clamp(v, max) {
  return Math.max(0, Math.min(max, Math.round(v)));
}

function move(x, y) {
  const now = Date.now();
  if (now - lastMove < 8) return; // throttle ~120Hz
  lastMove = now;
  if (isWin) {
    run(`powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${clamp(x, 32767)},${clamp(y, 32767)})"`);
  } else if (isMac) {
    run(`cliclick m:${clamp(x, 32767)},${clamp(y, 32767)}`);
  } else {
    run(`xdotool mousemove ${clamp(x, 32767)} ${clamp(y, 32767)}`);
  }
}

function click(button = 'left') {
  if (isWin) {
    const map = { left: '0x02,0x04', right: '0x08,0x10', middle: '0x20,0x40' };
    const [down, up] = map[button].split(',');
    run(`powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; Add-Type '[DllImport(\\"user32.dll\\")]public static extern void mouse_event(uint f,uint dx,uint dy,uint d,int e);' -Name M -Namespace W; [W.M]::mouse_event(${down},0,0,0,0); [W.M]::mouse_event(${up},0,0,0,0)"`);
  } else if (isMac) {
    run(`cliclick ${button === 'right' ? 'rc:' : 'c:'}`);
  } else {
    run(`xdotool click ${button === 'right' ? 3 : button === 'middle' ? 2 : 1}`);
  }
}

function scroll(dy) {
  const clicks = Math.max(-10, Math.min(10, Math.round(dy)));
  if (!clicks) return;
  if (isWin) {
    const dir = clicks > 0 ? 0x0800 : 0x0800;
    run(`powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; Add-Type '[DllImport(\\"user32.dll\\")]public static extern void mouse_event(uint f,uint dx,uint dy,uint d,int e);' -Name M -Namespace W; 1..${Math.abs(clicks)} | % { [W.M]::mouse_event(0x0800,0,0,${Math.sign(clicks) * 120},0) }"`);
  } else if (isMac) {
    run(`cliclick w:${clicks > 0 ? '-1' : '1'}`.replace('w:-1', 'w:-1'));
  } else {
    run(`xdotool click ${clicks > 0 ? 4 : 5}`);
  }
}

// key: kirim sebagai string; support modifier combos seperti "ctrl+shift+t"
function key(combo) {
  if (isWin) {
    const map = { ctrl: '^', shift: '+', alt: '%', win: '#' };
    let out = combo.replace(/\b(ctrl|shift|alt|win)\b\+/gi, (m, g) => map[g.toLowerCase()]);
    out = out.replace(/\b(enter|return)\b/i, '{ENTER}')
             .replace(/\btab\b/i, '{TAB}')
             .replace(/\besc\b/i, '{ESC}')
             .replace(/\bspace\b/i, ' ')
             .replace(/\bbackspace\b/i, '{BACKSPACE}')
             .replace(/\bdelete\b/i, '{DELETE}')
             .replace(/\bup\b/i, '{UP}').replace(/\bdown\b/i, '{DOWN}')
             .replace(/\bleft\b/i, '{LEFT}').replace(/\bright\b/i, '{RIGHT}');
    run(`powershell -NoProfile -NonInteractive -Command "$w=New-Object -ComObject WScript.Shell; $w.SendKeys('${out.replace(/'/g, "''")}')"`);
  } else if (isMac) {
    const parts = combo.split('+');
    const k = parts.pop();
    const mods = parts.map(p => ({ ctrl: 'ctrl', shift: 'shift', alt: 'alt', cmd: 'cmd', win: 'cmd' }[p.toLowerCase()])).filter(Boolean);
    const spec = { enter: 'return', esc: 'esc', space: 'space', tab: 'tab', backspace: 'delete', delete: 'fwd-delete' }[k.toLowerCase()] || k.toLowerCase();
    run(`cliclick ${mods.map(m => 'kd:' + m).join(' ')} ${mods.length ? '' : ''}kp:${spec} ${mods.slice().reverse().map(m => 'ku:' + m).join(' ')}`.replace(/\s+/g, ' '));
  } else {
    run(`xdotool key ${combo.replace(/\+/g, '+')}`);
  }
}

function type(text) {
  const safe = text.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  if (isWin) {
    run(`powershell -NoProfile -NonInteractive -Command "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait(\\"${safe.replace(/([+^%~(){}[\]])/g, '{$1}')}\\")"`);
  } else if (isMac) {
    run(`osascript -e 'tell application "System Events" to keystroke "${safe.replace(/'/g, "'\\''")}"'`);
  } else {
    run(`xdotool type --delay 12 "${safe.replace(/[$`]/g, '\\$&')}"`);
  }
}

function screenshotTarget() {
  return { w: 1920, h: 1080 };
}

module.exports = { move, click, scroll, key, type, screenshotTarget };