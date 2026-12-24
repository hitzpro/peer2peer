const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const W = process.platform === 'win32';
const M = process.platform === 'darwin';

let child = null, ready = false, queue = [], movePending = null, moveTimer = null;

const VK = {
  Escape: 27, Tab: 9, CapsLock: 20, Enter: 13, Backspace: 8, Space: 32,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
  Insert: 45, Delete: 46, Home: 36, End: 35, PageUp: 33, PageDown: 34,
  ShiftLeft: 160, ShiftRight: 161, ControlLeft: 162, ControlRight: 163,
  AltLeft: 164, AltRight: 165, MetaLeft: 91, MetaRight: 92, ContextMenu: 93,
  Minus: 189, Equal: 187, BracketLeft: 219, BracketRight: 221, Backslash: 220,
  Semicolon: 186, Quote: 222, Backquote: 192, Comma: 188, Period: 190, Slash: 191
};
for (let i = 1; i <= 12; i++) VK['F' + i] = 111 + i;
for (let i = 0; i <= 9; i++) { VK['Digit' + i] = 48 + i; VK['Numpad' + i] = 96 + i; }
for (let i = 0; i < 26; i++) VK['Key' + String.fromCharCode(65 + i)] = 65 + i;

const PS = `$ErrorActionPreference='SilentlyContinue'
Add-Type -TypeDefinition @"
using System;using System.Runtime.InteropServices;
public class D{
 [DllImport("user32.dll")]public static extern bool SetCursorPos(int x,int y);
 [DllImport("user32.dll")]public static extern void mouse_event(uint f,int dx,int dy,uint d,IntPtr e);
 [DllImport("user32.dll")]public static extern void keybd_event(byte k,byte s,uint f,IntPtr e);
}
"@
while($true){$l=[Console]::In.ReadLine();if($l -eq $null){break};$p=$l.Split(' ');try{
switch($p[0]){
 'M'{[D]::SetCursorPos([int]$p[1],[int]$p[2])|Out-Null}
 'D'{[D]::mouse_event(@{l=2;r=8;m=32}[$p[1]],0,0,0,[IntPtr]::Zero)}
 'U'{[D]::mouse_event(@{l=4;r=16;m=64}[$p[1]],0,0,0,[IntPtr]::Zero)}
 'C'{$d=@{l=2;r=8;m=32}[$p[1]];$u=@{l=4;r=16;m=64}[$p[1]];[D]::mouse_event($d,0,0,0,[IntPtr]::Zero);[D]::mouse_event($u,0,0,0,[IntPtr]::Zero)}
 'W'{[D]::mouse_event(0x800,0,0,[uint32]([int]$p[1]),[IntPtr]::Zero)}
 'KD'{[D]::keybd_event([byte]$p[1],0,0,[IntPtr]::Zero)}
 'KU'{[D]::keybd_event([byte]$p[1],0,2,[IntPtr]::Zero)}
}catch{}}`;

const SH = `while IFS=' ' read -r c a b; do
case "$c" in
 M) xdotool mousemove --sync "$a" "$b" ;;
 D) xdotool mousedown $a ;;
 U) xdotool mouseup $a ;;
 C) xdotool click --repeat ${'${b:-1}'} $a ;;
 W) if [ "$a" -gt 0 ]; then xdotool click --repeat $(( a / 120 < 1 ? 1 : a / 120 )) 4; else xdotool click --repeat $(( -a / 120 < 1 ? 1 : -a / 120 )) 5; fi ;;
 KD) xdotool keydown "$a" ;;
 KU) xdotool keyup "$a" ;;
esac
done`;

function flush() {
  if (!child) return;
  while (queue.length) {
    const line = queue.shift() + '\n';
    try { child.stdin.write(line); } catch { return; }
  }
}

function boot() {
  if (child) return;
  try {
    if (W) {
      const f = path.join(os.tmpdir(), 'dl-input.ps1');
      fs.writeFileSync(f, PS, 'utf8');
      child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', f],
        { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] });
    } else {
      const f = path.join(os.tmpdir(), 'dl-input.sh');
      fs.writeFileSync(f, SH, 'utf8');
      child = spawn('bash', [f], { stdio: ['pipe', 'ignore', 'ignore'] });
    }
    child.on('exit', () => { child = null; ready = false; queue = []; });
    setTimeout(() => { ready = true; flush(); }, 900);
  } catch { child = null; }
}

function send(line) {
  if (!child) boot();
  if (!ready) { queue.push(line); return; }
  try { child.stdin.write(line + '\n'); } catch { queue.push(line); }
}

function move(x, y) {
  movePending = [Math.round(x), Math.round(y)];
  if (moveTimer) return;
  moveTimer = setTimeout(() => {
    moveTimer = null;
    if (movePending) { send(`M ${movePending[0]} ${movePending[1]}`); movePending = null; }
  }, 10);
}

function click(btn = 'l') { send('C ' + btn); }

function scroll(d) {
  const ticks = Math.max(-8, Math.min(8, Math.round(-d / 100)));
  for (let i = 0; i < Math.abs(ticks); i++) send('W ' + (ticks > 0 ? 120 : -120));
}

function key(combo) {
  const parts = combo.split('+');
  const main = parts.pop();
  const vk = VK[main] || (main.length === 1 ? main.toUpperCase().charCodeAt(0) : 0);
  if (!vk) return;
  const mods = parts.map(p => ({ ctrl: 162, shift: 160, alt: 164, win: 91 }[p])).filter(Boolean);
  mods.forEach(m => send('KD ' + m));
  send('KD ' + vk); send('KU ' + vk);
  [...mods].reverse().forEach(m => send('KU ' + m));
}

function type(text) {
  for (const ch of text) {
    const vk = ch === '\n' ? 13 : ch === '\t' ? 9 : ch === ' ' ? 32
      : (ch.length === 1 && /[a-zA-Z0-9]/.test(ch)) ? ch.toUpperCase().charCodeAt(0) : 0;
    if (vk) { send('KD ' + vk); send('KU ' + vk); }
  }
}

module.exports = { move, click, scroll, key, type };