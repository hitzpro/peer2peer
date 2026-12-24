const { desktopCapturer } = require('electron');

async function listSources() {
  const s = await desktopCapturer.getSources({
    types: ['screen', 'window'],
    thumbnailSize: { width: 320, height: 180 }
  });
  return s.map(x => ({ id: x.id, name: x.name, thumb: x.thumbnail.toDataURL() }));
}

module.exports = { listSources };