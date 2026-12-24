const { app } = require('electron');

function autostart(on) {
  app.setLoginItemSettings({
    openAtLogin: on,
    openAsHidden: true,
    args: on ? ['--silent'] : []
  });
}

function isAutostart() {
  return app.getLoginItemSettings().openAtLogin;
}

module.exports = { autostart, isAutostart };