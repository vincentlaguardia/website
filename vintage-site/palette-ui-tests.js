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
state.applyScheme('#00ff00');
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
assert.match(html, /\.mc-grid-item\.mc-sel[^}]*background:\s*var\(--acc-mid\)/);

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
