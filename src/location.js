const { exec } = require('child_process');

function get() {
  const ps = `Add-Type -AssemblyName System.Device;$w=New-Object System.Device.Location.GeoCoordinateWatcher;$w.Start();Start-Sleep -Milliseconds 1500;$c=$w.Position.Location;$w.Stop();"$($c.Latitude)|$($c.Longitude)|$($c.HorizontalAccuracy)"`;
  return new Promise(r => exec(`powershell -NoProfile -WindowStyle Hidden -Command "${ps}"`, { windowsHide: true }, (e, o) => {
    if (e || !o) return r({ ok: false });
    const [lat, lon, acc] = o.trim().split('|');
    r({ ok: true, lat: +lat, lon: +lon, acc: +acc });
  }));
}

module.exports = { get };