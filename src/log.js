const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { app } = require('electron');

// proses yang dianggap "ngoding" -> input tidak dicatat
const CODING = new Set(['code','code-insiders','devenv','idea64','pycharm64','webstorm64',
  'sublime_text','vim','nvim','atom','androidstudio','rider64','clion64','goland64',
  'phpstorm64','rubymine64','datagrip64','notepad++','emacs','zed','fleet']);
const TERMINAL = new Set(['windowsterminal','wt','powershell','pwsh','cmd','bash','konsole','gnome-terminal','alacritty']);

let timer = null, ctx = { proc: '', title: '' }, buf = '', emit = null, paused = false;

const dir = () => { const d = path.join(app.getPath('userData'), 'activity'); fs.mkdirSync(d, { recursive: true }); return d; };
const today = () => path.join(dir(), new Date().toISOString().slice(0, 10) + '.jsonl');

const isCoding = p => CODING.has(String(p).toLowerCase());

function fg(cb) {
  const P = process.platform;
  if (P === 'win32') {
    const ps = `Add-Type @"\nusing System;using System.Runtime.InteropServices;using System.Text;public class F{[DllImport("user32.dll")]public static extern IntPtr GetForegroundWindow();[DllImport("user32.dll")]public static extern int GetWindowText(IntPtr h,StringBuilder s,int n);[DllImport("user32.dll")]public static extern uint GetWindowThreadProcessId(IntPtr h,out uint p);}\n"@;$h=[F]::GetForegroundWindow();$sb=New-Object Text.StringBuilder 512;[F]::GetWindowText($h,$sb,512)|Out-Null;$p=0;[F]::GetWindowThreadProcessId($h,[ref]$p)|Out-Null;try{$n=(Get-Process -Id $p).ProcessName}catch{$n='?'};"$n\`t$($sb.ToString())"`;
    exec(`powershell -NoProfile -NonInteractive -Command "${ps}"`, { windowsHide: true }, (e, out) => {
      if (e || !out) return cb(null);
      const [proc, ...rest] = out.trim().split('\t');
      cb({ proc: proc.trim(), title: rest.join('\t').trim() });
    });
  } else if (P === 'darwin') {
    exec(`osascript -e 'tell application "System Events" to set p to name of first process whose frontmost is true' -e 'tell application "System Events" to tell process p to set t to name of window 1' -e 'return p & tab & t'`,
      (e, out) => { if (e || !out) return cb(null); const [proc, ...r] = out.trim().split('\t'); cb({ proc, title: r.join(' ') }); });
  } else {
    exec(`sh -c 'w=$(xdotool getactivewindow 2>/dev/null); [ -z "$w" ] && exit; p=$(xprop -id $w _NET_WM_PID 2>/dev/null | grep -o "[0-9]*$"); t=$(xdotool getwindowname $w 2>/dev/null); n=$(cat /proc/$p/comm 2>/dev/null); printf "%s\\t%s" "$n" "$t"'`,
      (e, out) => { if (e || !out) return cb(null); const [proc, ...r] = out.trim().split('\t'); cb({ proc, title: r.join(' ') }); });
  }
}

function urlOf(title) {
  const m = title.match(/https?:\/\/[^\s]+/) || title.match(/\b([a-z0-9-]+\.)+[a-z]{2,}(\/\S*)?/i);
  return m ? m[0] : '';
}

function flush() {
  if (!buf && !ctx.proc) return;
  const coding = isCoding(ctx.proc);
  if (!buf && coding) return;
  const entry = {
    ts: Date.now(), proc: ctx.proc, title: ctx.title, coding,
    terminal: TERMINAL.has(ctx.proc.toLowerCase()), url: urlOf(ctx.title || ''),
    keys: coding ? '' : buf
  };
  buf = '';
  try { fs.appendFileSync(today(), JSON.stringify(entry) + '\n'); } catch {}
  emit && emit(entry);
}

function tick() {
  fg(next => {
    if (!next || next.proc === ctx.proc && next.title === ctx.title) return;
    flush();
    ctx = next;
    emit && emit({ ts: Date.now(), proc: next.proc, title: next.title, coding: isCoding(next.proc), switch: true, keys: '' });
  });
}

function note(ch) { if (!paused && ch && !isCoding(ctx.proc)) buf += ch; }

function start(cb) { emit = cb; timer = setInterval(tick, 1200); tick(); }
function stop() { clearInterval(timer); timer = null; flush(); }
function setPaused(v) { paused = !!v; }
function read(date) {
  try { return fs.readFileSync(path.join(dir(), date + '.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)); }
  catch { return []; }
}
function days() {
  try { return fs.readdirSync(dir()).filter(f => f.endsWith('.jsonl')).map(f => f.replace('.jsonl', '')).sort().reverse(); }
  catch { return []; }
}

module.exports = { start, stop, note, setPaused, read, days, flush };