const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing wallpaper code');
  return html.slice(first, last);
}
const saved = new Map();
const desktop = { style: {} };
const pendingImages = [];
const state = {
  URL, console,
  document: { getElementById: () => desktop },
  toAssetUrl: src => src,
  localStorage: {
    getItem: key => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
    removeItem: key => saved.delete(key)
  },
  Image: class {
    constructor() { this.naturalWidth = 3600; this.naturalHeight = 2338; }
    set src(value) { pendingImages.push(this); }
  }
};
vm.createContext(state);
vm.runInContext(section('let wallpaperApplyVersion', '\nasync function openBackgroundPickerWindow('), state);
state.initWallpaper();
assert.equal(desktop.style.backgroundImage, 'url(content/_backgrounds/trinityneo.jpg)', 'Default image stays the same');
assert.equal(desktop.style.backgroundRepeat, 'repeat', 'Fresh desktops use tiled wallpaper');
assert.equal(desktop.style.backgroundPosition, '0 0');
assert.equal(desktop.style.backgroundSize, '360px 234px', 'Default uses the existing tile scale');
assert.match(section('  #desktop {', '\n  #bliss-bg'), /360px 234px repeat/, 'Initial CSS is tiled before image loading');

state.applyWallpaper('custom.jpg', 'stretch');
state.initWallpaper();
assert.equal(desktop.style.backgroundImage, 'url(custom.jpg)');
assert.equal(desktop.style.backgroundSize, '100% 100%', 'Saved custom wallpaper fit is preserved');
assert.equal(desktop.style.backgroundRepeat, 'no-repeat');
state.applyWallpaper(null);
assert.equal(desktop.style.backgroundRepeat, 'repeat', 'Reset returns to the tiled default');
assert(!saved.has('site-wallpaper-src') && !saved.has('site-wallpaper-fit'));
const snapshot = section("  const originalSrc = localStorage.getItem('site-wallpaper-src')", '\n  // Track what the user has previewed');
assert.equal(vm.runInContext('(function() {' + snapshot + '; return originalFit; })()', state), 'tile',
  'Picker starts in tile mode when showing the default');
state.applyWallpaper('new-custom.jpg');
assert.equal(desktop.style.backgroundSize, 'cover', 'New custom images still default to fill');
state.applyWallpaper('custom.jpg', 'tile');
state.initWallpaper();
assert.equal(desktop.style.backgroundRepeat, 'repeat', 'Intentional saved tiling is preserved');
pendingImages.at(-1).onload();
assert.equal(desktop.style.backgroundSize, '360px 234px', 'Custom tile size follows image dimensions');
state.applyWallpaper('old.jpg', 'tile');
const oldImage = pendingImages.at(-1);
state.applyWallpaper(null);
assert.equal(desktop.style.backgroundSize, '360px 234px', 'Reset immediately restores the default tile size');
state.applyWallpaper('new.jpg', 'fill');
oldImage.onload();
assert.equal(desktop.style.backgroundSize, 'cover', 'Stale image loads cannot override a newer fit');
state.applyWallpaper('old.jpg', 'tile');
const settingsImage = pendingImages.at(-1);
state.BG_6CATS = 'six';
state.BG_7CATS = 'seven';
vm.runInContext(section('function applyBackgroundChoice(', '\n(function initBackgroundChoice()'), state);
state.applyBackgroundChoice('6');
settingsImage.onload();
assert.equal(desktop.style.backgroundImage, 'url(six)');
assert.equal(desktop.style.backgroundSize, 'cover', 'Settings wallpapers use fill and reject stale tile loads');
assert.equal(desktop.style.backgroundRepeat, 'no-repeat');

const pickerState = {
  originalSrc: null, previewSrc: null, previewFit: 'tile', fitChosen: false,
  resolveWallpaperUrl: state.resolveWallpaperUrl,
  clearSelectedThumbs() {}, applyWallpaper: (...args) => { pickerState.applied = args; },
  fitRow: { querySelector: () => pickerState.fillRadio }, fillRadio: { checked: false }
};
vm.createContext(pickerState);
vm.runInContext(section('  function selectWallpaperChoice(', '\n  function buildChoiceThumb('), pickerState);
pickerState.selectWallpaperChoice(null, 'content/_backgrounds/trinityneo.jpg');
assert.equal(pickerState.applied[1], 'tile', 'The built-in default remains tiled');
pickerState.selectWallpaperChoice(null, 'first.jpg');
assert.deepEqual(pickerState.applied, ['first.jpg', 'fill', false], 'First custom selection defaults to fill');
assert(pickerState.fillRadio.checked, 'Fill radio reflects the automatic fit');
pickerState.originalSrc = 'content/_backgrounds/trinityneo.jpg';
pickerState.previewSrc = pickerState.originalSrc;
pickerState.previewFit = 'tile';
pickerState.selectWallpaperChoice(null, 'first.jpg');
assert.equal(pickerState.applied[1], 'fill', 'A saved built-in default also switches the first custom image to Fill');
pickerState.originalSrc = null;
pickerState.previewSrc = null;
pickerState.previewFit = 'tile';
pickerState.fitChosen = true;
pickerState.selectWallpaperChoice(null, 'first.jpg');
assert.equal(pickerState.applied[1], 'tile', 'Explicit fit choices are preserved');
pickerState.originalSrc = 'saved.jpg';
pickerState.previewSrc = 'saved.jpg';
pickerState.previewFit = 'stretch';
pickerState.fitChosen = false;
pickerState.selectWallpaperChoice(null, 'other.jpg');
assert.equal(pickerState.applied[1], 'stretch', 'Saved custom fits remain selected');
console.log('Default tiled wallpaper, reset, picker state, and custom preferences passed.');
