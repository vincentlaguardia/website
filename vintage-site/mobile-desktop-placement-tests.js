const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(__dirname + '/mobile.js', 'utf8');
const first = source.indexOf('  function positionKey(');
const last = source.indexOf("\n  const desktop = document.getElementById('desktop-icons');\n  if (desktop)", first);
assert(first >= 0 && last > first, 'Missing mobile placement code');

function setup(width, height) {
  const values = new Map();
  const style = () => ({
    values: {},
    setProperty(key, value) { this.values[key] = value; },
    getPropertyValue(key) { return this.values[key] || ''; }
  });
  const desktop = {
    clientWidth: width, clientHeight: height, children: [], style: style(),
    querySelectorAll: () => desktop.children
  };
  const state = {
    mobile: { matches: true },
    window: { innerHeight: height, innerWidth: width, addEventListener() {} },
    document: {
      getElementById: id => id === 'desktop-icons' ? desktop : null,
      documentElement: { style: style() }
    },
    localStorage: {
      getItem: key => values.get(key) || null,
      setItem: (key, value) => values.set(key, value),
      removeItem: key => values.delete(key)
    }
  };
  vm.createContext(state);
  vm.runInContext(source.slice(first, last), state);
  function icon(id) {
    return {
      id: id === 'trash' ? 'trash-can-icon' : '',
      dataset: id === 'trash' ? {} : { itemId: id },
      style: style(), offsetWidth: 92, offsetHeight: 100
    };
  }
  function position(el) {
    return [parseFloat(el.style.getPropertyValue('--mobile-icon-left')),
      parseFloat(el.style.getPropertyValue('--mobile-icon-top'))];
  }
  return { state, desktop, values, icon, position };
}

const test = setup(390, 740);
const computer = test.icon('mycomputershortcut');
const trash = test.icon('trash');
const old = test.icon('old');
test.desktop.children = [trash, computer, old];
test.state.scatterDesktopIcons();
const before = test.desktop.children.map(test.position);
const folder = test.icon('new-folder');
test.desktop.children.unshift(folder);
test.state.scatterDesktopIcons();
assert.deepEqual([trash, computer, old].map(test.position), before, 'New folders do not move existing mobile icons');
assert(!before.some(pos => pos[0] === test.position(folder)[0] && pos[1] === test.position(folder)[1]),
  'A new mobile icon uses available space');
const folderPos = test.position(folder);
test.state.scatterDesktopIcons();
assert.deepEqual(test.position(folder), folderPos, 'Mobile rebuilds preserve new positions');

const full = setup(210, 144);
const fullComputer = full.icon('mycomputershortcut');
const fullTrash = full.icon('trash');
full.desktop.children = [fullComputer, fullTrash];
full.values.set('mobile-desktop-icon-pos-mycomputershortcut', JSON.stringify({ x: 8 / 110, top: 44 }));
full.values.set('mobile-desktop-icon-pos-trash-can-icon', JSON.stringify({ x: 108 / 110, top: 44 }));
full.state.scatterDesktopIcons();
const overflow = full.icon('overflow');
full.desktop.children.unshift(overflow);
full.state.scatterDesktopIcons();
assert.deepEqual(full.position(overflow), full.position(fullComputer), 'Mobile overflow stacks at My Computer');
assert.deepEqual(full.position(fullTrash), [108, 44], 'Mobile overflow does not move existing icons');
full.state.scatterDesktopIcons();
assert.deepEqual(full.position(overflow), full.position(fullComputer), 'Mobile overflow survives rebuilds');

console.log('Mobile desktop placement preserves existing positions and handles overflow.');
