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
    set src(value) { this.onload(); }
  }
};
vm.createContext(state);
vm.runInContext(section('const DEFAULT_WALLPAPER_SRC', '\nasync function openBackgroundPickerWindow('), state);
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
console.log('Default tiled wallpaper, reset, picker state, and custom preferences passed.');
