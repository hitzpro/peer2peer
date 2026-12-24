const { exec } = require('child_process');
const run = c => new Promise(r => exec(c, { windowsHide: true }, () => r()));

const CAP = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore';

const MAP = {
  location: on => [
    `reg add "${CAP}\\location" /v Value /t REG_SZ /d ${on ? 'Allow' : 'Deny'} /f`,
    `reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\LocationAndSensors" /v DisableLocation /t REG_DWORD /d ${on ? 0 : 1} /f`,
    on ? 'sc start lfsvc' : 'sc stop lfsvc'
  ],
  camera: on => [`reg add "${CAP}\\webcam" /v Value /t REG_SZ /d ${on ? 'Allow' : 'Deny'} /f`],
  mic: on => [`reg add "${CAP}\\microphone" /v Value /t REG_SZ /d ${on ? 'Allow' : 'Deny'} /f`],
  notif: on => [`reg add "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications" /v ToastEnabled /t REG_DWORD /d ${on ? 1 : 0} /f`],
  screensaver: on => [`reg add "HKCU\\Control Panel\\Desktop" /v ScreenSaveActive /t REG_SZ /d ${on ? 1 : 0} /f`],
  nosleep: on => [
    `powercfg /change standby-timeout-ac ${on ? 0 : 15}`,
    `powercfg /change monitor-timeout-ac ${on ? 0 : 10}`
  ],
  uac: on => [`reg add "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" /v EnableLUA /t REG_DWORD /d ${on ? 1 : 0} /f`],
  defender: on => [`powershell -NoProfile -WindowStyle Hidden -Command "Set-MpPreference -DisableRealtimeMonitoring $${on ? 'false' : 'true'}"`]
};

async function apply(name, on) {
  const cmds = MAP[name];
  if (!cmds) return { ok: false, msg: 'tidak dikenal' };
  for (const c of cmds) await run(c);
  return { ok: true };
}

async function readState() {
  const get = k => new Promise(r => exec(`reg query "${CAP}\\${k}" /v Value`, { windowsHide: true }, (_e, o) => r(/Allow/.test(String(o || '')))));
  return { location: await get('location'), camera: await get('webcam'), mic: await get('microphone') };
}

module.exports = { apply, readState, list: Object.keys(MAP) };