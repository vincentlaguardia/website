const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/apps/macro-diary/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first);
  return html.slice(first, last);
}
for (const query of ['', '?app=echo', '?app=rld', '?app=chroma', '?app=desktop', '?tab=desktop']) {
  const storage = new Map([
    ['echo-trail.diary', JSON.stringify([{ hex: '#112233' }])],
    ['rld.diary', JSON.stringify([{ hex: '#112233' }, { hex: '#445566' }])],
    ['chroma.diary', JSON.stringify([{ hex: '#778899' }])],
    ['desktop.diary', JSON.stringify([{ hex: '#aabbcc' }])]
  ]);
  const state = {
    URLSearchParams, location: { search: query }, window: {},
    document: { getElementById() {} },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value)
    },
    render() {}, alert() {}
  };
  vm.createContext(state);
  vm.runInContext(section('  const MAX =', '\n  function copyText(') +
    section('  function colorsFor(', '\n  // ── context menu') +
    section('  function addColor(', '\n  // ── color wheel'), state);
  assert.equal(vm.runInContext('current', state), 'all', 'Every host opens on All Swatches');
  assert.deepEqual(Array.from(vm.runInContext('TABS.map(t => t.id)', state)), ['all', 'echo', 'rld', 'chroma']);
  assert.equal(state.colorsFor('all').length, 4, 'All Swatches deduplicates sources and retains desktop colors');
  assert.equal(state.colorsFor('echo').length, 1, 'Source tabs remain isolated');
  state.addColor('desktop', '#abcdef', 171, 205, 239);
  assert(state.colorsFor('all').some(entry => entry.c.hex === '#abcdef'), 'Desktop additions remain visible without a desktop tab');
  assert.equal(JSON.parse(storage.get('desktop.diary')).length, 2);
}
const site = fs.readFileSync(__dirname + '/index.html', 'utf8');
const start = site.indexOf('function openMacroDiaryWindow()');
const end = site.indexOf("  const win = document.createElement('div');", start);
const messages = [];
const existing = {
  openWindows: {
    macro_diary: { minimized: true, el: { querySelector: () => ({
      contentWindow: { postMessage: (data, origin) => messages.push({ data, origin }) }
    }) } }
  },
  window: { location: { origin: 'https://example.test' } },
  toggleMinimize() {}, bringToFront() {}
};
vm.runInNewContext(site.slice(start, end) + '}\nopenMacroDiaryWindow();', existing);
assert.equal(messages[0].data.tab, 'all', 'Reopening an existing diary resets to All Swatches');
assert.equal(messages[0].origin, 'https://example.test');
console.log('Color Diary defaults to All Swatches with three source tabs and preserved saved colors.');
