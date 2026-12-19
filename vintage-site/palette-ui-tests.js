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
const state = {
  document: { documentElement: { style: { setProperty: (key, value) => { properties[key] = value; } } } },
  localStorage: { setItem() {} }
};
vm.createContext(state);
vm.runInContext(section('function _hexToHsl(', '\n// Restore saved scheme on load'), state);
state.applyScheme('#ff0000');
const red = { ...properties };
state.applyScheme('#00ff00');
assert.notEqual(properties['--acc-mid'], red['--acc-mid'], 'Selection color follows the palette');
assert.equal(red['--scheme-hue'], '0deg');
assert.equal(properties['--scheme-hue'], '120deg', 'Browser icon hue follows the palette');
assert.match(html, /\.icon-ie\s*\{[^}]*hue-rotate\(calc\(var\(--scheme-hue/);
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
