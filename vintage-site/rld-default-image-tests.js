const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/apps/rld/index.html', 'utf8');
const start = html.indexOf('  function loadDefaultImage(){');
const end = html.indexOf('\n  // Desktop-drop URLs', start);
const images = [], loaded = [], status = {};
const state = {
  Image: class { constructor() { images.push(this); } },
  setImage: (...args) => loaded.push(args),
  $: () => status
};
vm.createContext(state);
vm.runInContext(html.match(/const DEFAULT_IMAGE_NAME = .*;\n\s*let imageLoaded = false;/)[0] +
  html.slice(start, end), state);
state.loadDefaultImage();
assert.equal(images[0].src, '../../content/_assets/private/rld-icon.png');
assert(fs.existsSync(__dirname + '/content/_assets/private/rld-icon.png'));
images[0].onload();
assert.equal(loaded[0][0], images[0]);
assert.equal(loaded[0][1], 'rld-icon.png');
assert.equal(loaded[0][2].isDefault, true);
vm.runInContext('imageLoaded = true;', state);
state.loadDefaultImage();
images[1].onload();
assert.equal(loaded.length, 1, 'A late default load does not replace imported artwork');
vm.runInContext('imageLoaded = false;', state);
state.loadDefaultImage();
images[2].onerror();
assert.equal(status.textContent, 'Could not load default image');
console.log('RLD default artwork loading and import protection passed.');
