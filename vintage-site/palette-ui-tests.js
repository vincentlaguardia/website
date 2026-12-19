const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing palette code: ' + start);
  return html.slice(first, last);
}

const properties = {};
const channels = {};
const state = {
  document: {
    documentElement: { style: { setProperty: (key, value) => { properties[key] = value; } } },
    getElementById: id => ({ setAttribute: (key, value) => { channels[id] = value.split(' ').map(Number); } })
  },
  localStorage: { setItem() {} }
};
vm.createContext(state);
vm.runInContext(section('function _hexToHsl(', '\n// Restore saved scheme on load'), state);
state.applyScheme('#ff0000');
const red = { ...properties };
const redChannels = { ...channels };
assert.equal(red['--rld-label-color'], '#ff0000', 'RLD label uses the selected color');
state.applyScheme('#00ff00');
assert.equal(properties['--rld-label-color'], '#00ff00', 'RLD label updates when the palette changes');
assert.notEqual(properties['--acc-mid'], red['--acc-mid'], 'Selection color follows the palette');
assert.deepEqual(['r', 'g', 'b'].map(c => redChannels['ie-palette-' + c][0]), [1, 0, 0]);
assert.deepEqual(['r', 'g', 'b'].map(c => channels['ie-palette-' + c][0]), [0, 1, 0],
  'The dark letter changes to the selected main color rather than staying black');
for (const color of ['#9868c0', '#e89870', '#226870']) {
  state.applyScheme(color);
  const main = ['r', 'g', 'b'].map(c => channels['ie-palette-' + c][0]);
  const expected = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
  assert.deepEqual(main, expected);
  assert.deepEqual(['r', 'g', 'b'].map(c => channels['ie-palette-' + c][1]), main,
    'Dark shaded pixels retain the main color');
  const accent = ['r', 'g', 'b'].map(c => channels['ie-palette-' + c][2]);
  const [h] = state._hexToHsl(color);
  const accentHex = '#' + accent.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const [accentHue] = state._hexToHsl(accentHex);
  assert(Math.abs(((accentHue - h + 360) % 360) - 120) < 1, 'Ring uses the second triadic hue');
  const highlight = ['r', 'g', 'b'].map(c => channels['ie-palette-' + c][3]);
  const highlightHex = '#' + highlight.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const [highlightHue] = state._hexToHsl(highlightHex);
  assert(Math.abs(((highlightHue - h + 360) % 360) - 240) < 2, 'Highlights use the third triadic hue');
}
assert.match(html, /\.icon-ie\s*\{ filter: url\(#ie-palette-tint\)/);
assert.match(html, /<filter id="ie-palette-tint" color-interpolation-filters="sRGB">/);
assert.match(html, /<feColorMatrix type="saturate" values="0"\/>/);
assert.match(html, /imgIcon\(IE_SHORTCUT_ICON, size, 'icon-ie'\)/);
assert.match(html, /imgIcon\(IE_SHORTCUT_ICON, 14, 'icon-ie'\)/);
assert.match(html, /\.icon-rld\s*\{ background: radial-gradient\(circle closest-side, var\(--rld-label-color/);
assert.match(html, /imgIcon\(RLD_SHORTCUT_ICON, size, 'icon-rld'\)/);
assert.match(html, /imgIcon\(RLD_SHORTCUT_ICON, 14, 'icon-rld'\)/);
const rldIcon = fs.readFileSync(__dirname + '/content/_assets/private/rld-icon.svg', 'utf8');
assert.match(rldIcon, /<circle cx="48" cy="48" r="16" fill="black"\/>/);
assert.match(rldIcon, /mask="url\(#label-cutout\)"/);
assert.match(rldIcon, /<rect x="1" y="1" width="94" height="94"/, 'RLD icon has a square jacket');
assert.doesNotMatch(rldIcon, /M39 41|M37 57/, 'RLD label has no decorative half rings');
assert.match(html, /\.mc-grid-item\.mc-sel[^}]*background:\s*var\(--acc-mid\)/);
let diaryOpened = false;
const paletteEntry = html.match(/\{ label: 'Palette', onClick: \w+ \}/);
assert(paletteEntry, 'Desktop retains the Palette menu item');
vm.runInNewContext('(' + paletteEntry[0] + ').onClick()', {
  openMacroDiaryWindow() { diaryOpened = true; }
});
assert(diaryOpened, 'Right-click Palette opens Color Diary');
assert.doesNotMatch(html, /function openSchemeWindow\(/, 'The old swatch window is removed');
const pickCode = '(function() {' + section("  if (e.data.type === 'macro-diary-use'", "  if (e.data.type === 'macro-diary-close'") + '})()';
const picked = [], warnings = [];
const pickState = {
  e: { data: { type: 'macro-diary-use', hex: '#226870' } },
  isFromMacroDiary: true,
  applyScheme: color => picked.push(color),
  console: { warn: message => warnings.push(message) }
};
vm.runInNewContext(pickCode, pickState);
assert.deepEqual(picked, ['#226870'], 'Picking a Color Diary swatch changes the desktop palette');
pickState.e.data.hex = 'invalid';
vm.runInNewContext(pickCode, pickState);
assert.equal(picked.length, 1, 'Invalid diary colors are not applied');
assert.equal(warnings.length, 1, 'Invalid diary colors are reported');
pickState.e.data.hex = '#ff0000';
pickState.isFromMacroDiary = false;
vm.runInNewContext(pickCode, pickState);
assert.equal(picked.length, 1, 'Untrusted frames cannot change the palette');

const fontProperties = {}, fontAttributes = {}, savedSizes = [];
function fontElement() {
  return {
    children: [], listeners: {}, style: {}, classList: { add() {} },
    appendChild(child) { this.children.push(child); },
    setAttribute() {},
    addEventListener(type, handler) { this.listeners[type] = handler; }
  };
}
const fontState = {
  window: {},
  document: {
    documentElement: {
      style: { setProperty: (key, value) => { fontProperties[key] = value; } },
      toggleAttribute: (key, enabled) => { fontAttributes[key] = enabled; }
    },
    createElement: fontElement
  },
  localStorage: {
    getItem: () => '16',
    setItem: (key, value) => savedSizes.push([key, value])
  },
  console: { warn() {} }
};
vm.createContext(fontState);
vm.runInContext(section('let uiFontSize = 12;', '\nfunction closeSubmenu(') + '\nconst openWindows = {};', fontState);
assert.equal(fontProperties['--ui-font-size'], '16px', 'Saved font size is restored');
const sizeEntry = fontState.buildFontContextMenuEntries()[0];
assert.equal(sizeEntry.label, 'Font Size', 'Font Size is available under Fonts even without custom fonts');
const menu = fontElement();
vm.runInContext(section('function buildMenuRows(', '\nfunction showContextMenu('), fontState);
fontState.buildMenuRows([sizeEntry], menu, true);
const sizeSlider = menu.children[0].children[1];
sizeSlider.value = '14';
sizeSlider.listeners.input();
assert.equal(fontProperties['--ui-font-size'], '14px', 'Slider changes UI font size live');
assert.equal(menu.children[0].children[2].textContent, '14px', 'Slider shows the selected size');
assert.deepEqual(savedSizes.at(-1), ['site-ui-font-size', '14'], 'Selected size persists');
let menuClickStopped = false;
menu.children[0].listeners.click({ stopPropagation() { menuClickStopped = true; } });
assert(menuClickStopped, 'Using the slider keeps the dropdown open');
fontState.applyUIFontSize(12);
assert.equal(fontAttributes['data-ui-font-size'], false, 'Default size restores the original UI sizing');
fontState.applyUIFontSize(100);
assert.equal(fontProperties['--ui-font-size'], '18px', 'Font size is bounded to avoid excessive UI growth');
fontState.applyUIFontSize('invalid');
assert.equal(fontProperties['--ui-font-size'], '18px', 'Invalid values do not change UI sizing');

function element() {
  const classes = new Set();
  return {
    classList: {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name)
    }
  };
}
const first = element(), second = element();
const selection = {
  filePane: { querySelectorAll: () => [first, second].filter(el => el.classList.contains('mc-sel')) }
};
vm.createContext(selection);
vm.runInContext(section('  function clearSelectedItems()', '\n  function renderThumbnails('), selection);
first.classList.add('mc-sel', 'selected');
second.classList.add('mc-sel');
selection.clearSelectedItems();
assert(!first.classList.contains('selected') && !first.classList.contains('mc-sel'));
assert(!second.classList.contains('mc-sel'), 'Selecting another item clears previous grid and list selections');
assert.doesNotMatch(section('  function renderThumbnails(', '\n  function renderList('), /#000080/);

for (const app of ['echo-trail', 'rld']) {
  const source = fs.readFileSync(__dirname + '/apps/' + app + '/index.html', 'utf8');
  const prefix = app === 'rld' ? '.doc-tabs' : '.toolbar';
  assert(source.includes(prefix + ' .mode-btn{') || source.includes(prefix + ' .mode-btn {'));
  assert.match(source, /--scheme-color,\s*#9868c0\) 45%, black/);
  assert.match(source, /--scheme-color,\s*#9868c0\) 65%, black/);
  assert.match(source, /addEventListener\('storage'.*syncSchemeColor/);
}
console.log('Palette-aware app controls, selection, and browser icon checks passed.');
