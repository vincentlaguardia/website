const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const extract = (start, end) => {
  const first = html.indexOf(start);
  const last = html.indexOf(end, first);
  assert(first >= 0 && last > first);
  return html.slice(first, last);
};
const classes = new Set();
const image = {
  hidden: true,
  parentElement: { classList: {
    add: value => classes.add(value),
    remove: value => classes.delete(value)
  } },
  removeAttribute(name) { delete this[name]; }
};
const errors = [];
const state = {
  DEXY_ALBUM_PATH: 'content/desktop/Talazuri/albums/d  e    x       y [tzr001]',
  items: {}, mpPlaylist: ['track'], mpIndex: 0,
  document: { getElementById: () => image },
  console: { error: (...args) => errors.push(args) }
};
vm.createContext(state);
vm.runInContext(
  extract('function toAssetUrl(', '\nfunction normalizeManifestUrl(') +
  extract('function mpGetTrackArt(', "\n['timeupdate'"),
  state
);

function check(item, filename) {
  const expected = filename ? 'content/desktop/album art/' + filename : '';
  assert.equal(decodeURIComponent(state.mpGetTrackArt(item)), expected);
  if (filename) assert(fs.existsSync(path.join(__dirname, expected)), 'Mapped art exists');
}
const dexyPath = state.DEXY_ALBUM_PATH;
const dexyTracks = JSON.parse(fs.readFileSync(path.join(__dirname, dexyPath, 'manifest.json')));
for (const entry of dexyTracks) {
  check({ type: 'audio', name: entry.name, filePath: dexyPath + '/' + entry.name }, 'tzr001 [d e x y].png');
  check({ type: 'audio', name: entry.name }, 'tzr001 [d e x y].png');
}
const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
const covers = ['livvy am.jpg', 'livvy am 5.jpg', 'livvvy am 3.jpg', 'livva am2.jpg', 'livva am 4.jpg'];
weekdays.forEach((day, index) => check({
  type: 'audio', name: day + '.mp3',
  filePath: 'content/desktop/Talazuri/albums/livvy am/tracks/' + day + '.mp3'
}, covers[index]));
weekdays.forEach((day, index) => check({
  type: 'audio', name: day + '.mp3', file: 'audio/' + day + '.mp3'
}, covers[index]));
check({ type: 'audio', name: 'i will literally kill myself in front of you if you ever leave me.mp3' }, 'takataka.png');
check({ type: 'audio', name: 'monday.mp3', filePath: 'another album/monday.mp3' }, '');
check({ type: 'audio', name: 'unknown.mp3' }, '');
check({ type: 'picture', name: dexyTracks[0].name }, '');
check(undefined, '');

state.items.track = { type: 'audio', name: dexyTracks[0].name };
state.mpUpdateTrackArt();
assert(image.hidden, 'Wait for cover load before replacing the eye');
image.onload();
assert(!image.hidden && classes.has('has-art'));
state.mpUpdateTrackArt();
image.onerror();
assert(image.hidden && !classes.has('has-art'), 'Failed covers restore the original eye');
assert.equal(errors.length, 1, 'Failed covers report an error');
state.items.track = { type: 'audio', name: 'unknown.mp3' };
state.mpUpdateTrackArt();
assert.equal(image.src, undefined, 'Unmapped tracks clear the previous cover');
assert(image.hidden && !classes.has('has-art'));

const desktopManifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'content/desktop/manifest.json')));
assert(desktopManifest.some(entry => entry.type === 'folder' && entry.name === 'album art'));
const artDir = path.join(__dirname, 'content/desktop/album art');
const artManifest = JSON.parse(fs.readFileSync(path.join(artDir, 'manifest.json')));
const uploadedNames = fs.readdirSync(artDir).filter(name => !name.startsWith('.') && name !== 'manifest.json').sort();
assert.deepEqual(artManifest.map(entry => entry.name).sort(), uploadedNames, 'Every upload is visible');
for (const entry of artManifest) assert.equal(entry.size, fs.statSync(path.join(artDir, entry.name)).size);
console.log('Album artwork mappings, loading, fallback, and desktop contents passed.');
