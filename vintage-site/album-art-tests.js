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
const imageClasses = new Set();
const preview = { disabled: true };
const image = {
  classList: { toggle: (name, enabled) => enabled ? imageClasses.add(name) : imageClasses.delete(name) },
  getAttribute(name) { return this[name]; },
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
  document: { getElementById: id => id === 'mp-art-preview' ? preview : image },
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
const singleName = 'i will literally kill myself in front of you if you ever leave me.mp3';
for (const item of [
  { type: 'audio', name: singleName },
  { type: 'audio', name: singleName, file: 'audio/' + singleName },
  { type: 'audio', name: singleName, filePath: 'content/desktop/' + singleName }
]) {
  assert.equal(decodeURIComponent(state.mpGetTrackArt(item)), 'content/desktop/album art/uhoh8.jpg');
}
assert(fs.existsSync(path.join(__dirname, 'content/desktop/album art/uhoh8.jpg')));
check({ type: 'audio', name: 'monday.mp3', filePath: 'another album/monday.mp3' }, '');
check({ type: 'audio', name: 'unknown.mp3' }, '');
check({ type: 'picture', name: dexyTracks[0].name }, '');
check(undefined, '');

state.items.track = { type: 'audio', name: dexyTracks[0].name };
state.mpUpdateTrackArt();
assert(image.hidden, 'Wait for cover load before replacing the eye');
image.onload();
assert(!image.hidden && classes.has('has-art'));
assert(!preview.disabled, 'Loaded artwork enables preview');
state.mpUpdateTrackArt();
image.onerror();
assert(image.hidden && !classes.has('has-art'), 'Failed covers restore the original eye');
assert(preview.disabled, 'Failed artwork disables preview');
assert.equal(errors.length, 1, 'Failed covers report an error');
state.items.track = { type: 'audio', name: 'unknown.mp3' };
state.mpUpdateTrackArt();
assert.equal(image.src, undefined, 'Unmapped tracks clear the previous cover');
assert(image.hidden && !classes.has('has-art'));

const desktopManifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'content/desktop/manifest.json')));
assert(desktopManifest.some(entry => entry.type === 'folder' && entry.name === 'album art'));
assert(!desktopManifest.some(entry => ['avril.jpeg', 'uhoh8.jpg'].includes(entry.name)), 'Removed images stay off the desktop');
assert(!fs.existsSync(path.join(__dirname, 'content/desktop/avril.jpeg')));
assert(!fs.existsSync(path.join(__dirname, 'content/desktop/uhoh8.jpg')));
const artDir = path.join(__dirname, 'content/desktop/album art');
const artManifest = JSON.parse(fs.readFileSync(path.join(artDir, 'manifest.json')));
assert(artManifest.some(entry => entry.name === 'uhoh8.jpg'), 'Moved cover is visible in album art');
const uploadedNames = fs.readdirSync(artDir).filter(name => !name.startsWith('.') && name !== 'manifest.json').sort();
assert.deepEqual(artManifest.map(entry => entry.name).sort(), uploadedNames, 'Every upload is visible');
for (const entry of artManifest) assert.equal(entry.size, fs.statSync(path.join(artDir, entry.name)).size);
console.log('Album artwork mappings, loading, fallback, and desktop contents passed.');

const listeners = {};
state.mpAudio = { addEventListener: (event, handler) => { listeners[event] = handler; } };
let opened;
state.openPictureWindow = (...args) => { opened = args; };
vm.runInContext(extract('let mpIsPlaying = false;', "// Formats a band's cutoff"), state);
assert.match(html, /animation: face-record-spin calc\(60s \/ 21\.45\) linear infinite;\s*animation-play-state: paused;/);
for (const event of ['pause', 'waiting', 'ended', 'emptied', 'error']) {
  listeners.playing();
  assert(imageClasses.has('playing'), 'Playing starts rotation');
  listeners[event]();
  assert(!imageClasses.has('playing'), event + ' stops rotation');
}
state.items.track = { type: 'audio', name: dexyTracks[0].name };
state.mpUpdateTrackArt();
state.mpOpenArtPreview();
assert.equal(opened, undefined, 'Unloaded artwork cannot open');
image.onload();
state.mpOpenArtPreview();
assert.equal(opened[2].previewItem.file, image.src);
assert.equal(opened[2].previewItem.type, 'picture');
assert(opened[2].quickPreview && opened[2].albumArtPreview);
state.pvState = { albumArtPreview: true };
state.pvApplyPictureLayout = () => {};
state.pvSyncViewOptions = () => {};
const media = { tagName: 'IMG', naturalWidth: 500, naturalHeight: 500 };
const content = { clientWidth: 512, clientHeight: 390, querySelector: () => media };
const win = { style: { width: '520px', height: '460px' }, querySelector: () => content };
let desktopWidth = 1280, desktopHeight = 800;
state.document.getElementById = id => id === 'desktop' ? {
  clientWidth: desktopWidth,
  getBoundingClientRect: () => ({ width: desktopWidth, height: desktopHeight })
} : id === 'taskbar' ? { offsetHeight: 40 } : null;
vm.runInContext(extract('function pvApplyQuickPreviewLayout(', '\nfunction pvSyncViewOptions('), state);
for (const [width, height] of [[1280, 800], [800, 600], [2400, 1600]]) {
  desktopWidth = width; desktopHeight = height;
  win.style.width = '520px'; win.style.height = '460px';
  state.pvApplyQuickPreviewLayout(win, {});
  const contentWidth = parseInt(win.style.width, 10) - 8;
  const contentHeight = parseInt(win.style.height, 10) - 70;
  assert.equal(contentWidth, contentHeight, 'Artwork content is square');
  assert(contentWidth <= 1200 && parseInt(win.style.width, 10) <= width - 28);
  assert(parseInt(win.style.height, 10) <= height - 40 - 28);
  assert.equal(state.pvState.pictureViewMode, 'fit');
}
console.log('Artwork preview sizing and playback synchronization passed.');

const toolbar = {};
const pictureGroup = { hidden: false, scrollWidth: 620 };
state.window = { innerWidth: 1280, matchMedia: () => ({ matches: false }) };
state.getComputedStyle = el => el === toolbar
  ? { paddingLeft: '6px', paddingRight: '6px' }
  : { borderLeftWidth: '2px', borderRightWidth: '2px' };
win.querySelector = selector => selector === '.win98-menubar' ? toolbar
  : selector === '[data-pv-menu="picture"]' ? pictureGroup : content;
vm.runInContext(extract('function pvUpdateMinimumWidth(', "\nwindow.addEventListener('sitefontchange'"), state);
desktopWidth = 1280; desktopHeight = 900;
media.naturalWidth = 250; media.naturalHeight = 800;
state.pvState = { albumArtPreview: false };
win.style.width = '520px'; win.style.height = '460px';
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '636px', 'Preview minimum fits the entire toolbar with padding and borders');
state.pvApplyQuickPreviewLayout(win, {});
assert(parseFloat(win.style.width) >= 636, 'Portrait quick previews keep toolbar controls on a single row');
pictureGroup.scrollWidth = 850;
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '866px', 'Minimum adapts to larger UI fonts');
assert(parseFloat(win.style.width) >= 866);
win.style.left = '700px';
win.style.width = '636px';
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.left, '414px', 'A growing preview stays inside the desktop');
win.style.display = 'none';
pictureGroup.scrollWidth = 0;
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '866px', 'Minimized previews retain their measured width');
win.style.display = 'flex';
pictureGroup.scrollWidth = 850;
pictureGroup.hidden = true;
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '260px', 'Audio and video previews restore the smaller minimum');
pictureGroup.hidden = false;
state.window.innerWidth = 800;
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '772px', 'Minimum remains within the desktop viewport');
state.window.matchMedia = () => ({ matches: true });
state.pvUpdateMinimumWidth(win);
assert.equal(win.style.minWidth, '260px', 'Mobile retains its responsive minimum');
assert.match(html, /\.pv-view-option \{[^}]*white-space: nowrap; flex-shrink: 0;/,
  'Toolbar labels neither wrap nor shrink');
assert.match(html, /\.picture-window \.win98-menubar \{[^}]*height: auto;[^}]*overflow-x: auto;/,
  'The toolbar can grow to accommodate a scrollbar');
assert.match(html, /if \(id === 'picviewer'\) pvUpdateMinimumWidth\(w\.el\)/,
  'Restoring a preview remeasures the toolbar');
assert.match(html, /document\.fonts\.addEventListener\('loadingdone', pvRefreshFontMeasurement\)/,
  'Completed font loads trigger another measurement');
console.log('Portrait quick previews keep a single toolbar row at the selected UI font size.');
