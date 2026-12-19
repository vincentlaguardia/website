const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing desktop placement code');
  return html.slice(first, last);
}
const values = new Map();
const state = {
  window: { innerWidth: 800, innerHeight: 600, dispatchEvent() {} },
  Event: class Event { constructor(type) { this.type = type; } },
  DESKTOP_ICON_WIDTH: 190, DESKTOP_ICON_LABEL_HEIGHT: 56,
  DESKTOP_ICON_MIN_MARGIN: 4, DESKTOP_TASKBAR_HEIGHT: 30, DESKTOP_TASKBAR_GAP: 4,
  getDesktopIconSize: () => 96,
  items: {},
  localStorage: {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  }
};
vm.createContext(state);
vm.runInContext(
  section('function desktopIconPlacementBounds(', '\nfunction placeLeftGridDesktopPos(') +
  section('function placeNewDesktopIcons(', '\nfunction buildDesktopIcons()'),
  state
);
state.desktopMediaPlayerExclusionRect = () => null;
function icon(id, left, top, saved = true) {
  const el = { id: id === 'trash' ? 'trash-can-icon' : '', dataset: {}, style: { left: left + 'px', top: top + 'px' } };
  if (id !== 'trash') { el.dataset.itemId = id; state.items[id] = { type: 'folder' }; }
  if (saved) values.set('desktop-icon-pos-' + id, JSON.stringify({ left, top }));
  return el;
}
function wrap(icons) {
  return {
    querySelectorAll: () => icons,
    querySelector: selector => icons.find(el => selector === '#trash-can-icon'
      ? el.id === 'trash-can-icon' : el.dataset.itemId === 'mycomputershortcut') || null
  };
}
function position(el) { return [parseFloat(el.style.left), parseFloat(el.style.top)]; }

const trash = icon('trash', 4, 4);
const computer = icon('mycomputershortcut', 215, 4);
const existing = icon('existing', 215, 4);
const added = icon('new-folder', 215, 4, false);
state.placeNewDesktopIcons(wrap([trash, computer, existing, added]));
assert.deepEqual(position(computer), [215, 4], 'My Computer stays in its saved position');
assert.deepEqual(position(existing), [215, 4], 'Intentional overlaps stay untouched');
assert.notDeepEqual(position(added), [215, 4], 'A new icon uses free space');
assert(values.has('desktop-icon-pos-new-folder'), 'The new position is saved');
const addedPosition = position(added);
state.placeNewDesktopIcons(wrap([trash, computer, existing, added]));
assert.deepEqual(position(added), addedPosition, 'Rebuilds retain assigned positions');

values.clear();
state.window.innerWidth = 400;
state.window.innerHeight = 380;
const fullTrash = icon('trash', 4, 4);
const fullComputer = icon('mycomputershortcut', 202, 4);
const lowerLeft = icon('lower-left', 4, 168);
const lowerRight = icon('lower-right', 202, 168);
const overflow = icon('overflow', 4, 4, false);
state.placeNewDesktopIcons(wrap([fullTrash, fullComputer, lowerLeft, lowerRight, overflow]));
assert.deepEqual(position(overflow), position(fullComputer), 'Overflow stacks at My Computer');
assert.deepEqual(position(lowerLeft), [4, 168], 'Overflow does not move existing icons');
const secondOverflow = icon('overflow-2', 4, 4, false);
state.placeNewDesktopIcons(wrap([fullTrash, fullComputer, lowerLeft, lowerRight, overflow, secondOverflow]));
assert.deepEqual(position(secondOverflow), position(fullComputer), 'Multiple overflow icons stack at My Computer');

values.clear();
state.window.innerWidth = 388;
state.window.innerHeight = 190;
const tightComputer = icon('mycomputershortcut', 4, 4);
const tightFit = icon('tight-fit', 4, 4, false);
state.placeNewDesktopIcons(wrap([tightComputer, tightFit]));
assert.deepEqual(position(tightFit), [194, 4], 'Use the remaining space before stacking when icons must touch');

values.clear();
state.window.innerWidth = 800;
state.window.innerHeight = 600;
const desktop = {
  children: [], dataset: {},
  set innerHTML(value) { this.children = []; },
  appendChild(el) { this.children.push(el); },
  querySelectorAll() { return this.children; },
  querySelector(selector) {
    if (selector === '#trash-can-icon') return this.children.find(el => el.id === 'trash-can-icon') || null;
    const match = selector.match(/data-item-id="([^"]+)"/);
    return match ? this.children.find(el => el.dataset.itemId === match[1]) || null : null;
  }
};
state.document = {
  createElement: () => ({
    dataset: {}, style: {}, addEventListener() {},
    querySelector: () => ({ textContent: '' })
  }),
  getElementById: () => desktop,
  querySelectorAll: () => desktop.children,
  querySelector: selector => desktop.querySelector(selector)
};
state.items = {
  desktop: { type: 'folder', children: ['mycomputershortcut', 'old'] },
  mycomputershortcut: { type: 'shortcut', name: 'My Computer' },
  old: { type: 'folder', name: 'Old' }
};
state.customFolders = {};
state.trashItems = [];
state.INTERFACE_DESKTOP_SHORTCUT_ID = 'interface';
state.DESKTOP_MP3_ID = 'mp3';
state.buildChaoticDesktopDefaultLayout = () => ({
  trash: { left: 4, top: 4 },
  byId: Object.fromEntries(state.items.desktop.children.map((id, i) =>
    [id, { left: 202 * (i % 3), top: state.items.desktop.children.length * 10 }]))
});
state.desktopDefaultPosition = () => ({ left: 4, top: 4 });
state.getIcon = () => '';
state.trashIconMarkup = () => '';
state.getItemDisplayName = (id, item) => item.name;
state.makeDesktopIconDraggable = () => {};
state.saveCustomFolders = () => {};
state.persistFolderChildren = () => {};
state.pushUndo = () => {};
state.generateUniqueFolderName = () => 'New Folder';
state.startInlineRename = (label, id, onDone) => { state.finishRename = onDone; };
vm.runInContext(
  section('function snapshotDesktopPositions()', '\nfunction deleteItem(') +
  section('function createNewFolder(', '\n// Shared "New Folder" action') +
  section('function triggerDesktopNewFolder()', '\nfunction renameItem(') +
  section('function desktopSlotPosition(', '\nfunction desktopDefaultPosition(') +
  section('function cleanUpDesktopBySort(', '\n// Place only icons without saved positions') +
  section('function buildDesktopIcons()', '\n  // right-click on blank desktop space') + '\n}',
  state
);
state.buildDesktopIcons();
const before = Object.fromEntries(desktop.children.map(el => [el.id || el.dataset.itemId, position(el)]));
state.triggerDesktopNewFolder();
for (const [id, pos] of Object.entries(before)) {
  const el = desktop.children.find(child => (child.id || child.dataset.itemId) === id);
  assert.deepEqual(position(el), pos, 'Creating a folder must not move ' + id);
}
const newId = state.items.desktop.children.at(-1);
const newFolderPosition = position(desktop.children.find(el => el.dataset.itemId === newId));
state.finishRename();
assert.deepEqual(position(desktop.children.find(el => el.dataset.itemId === newId)), newFolderPosition,
  'Finishing rename keeps the new folder in place');
state.items.shortcut = { type: 'shortcut', name: 'New shortcut' };
state.items.desktop.children.push('shortcut');
state.buildDesktopIcons();
for (const [id, pos] of Object.entries(before)) {
  const el = desktop.children.find(child => (child.id || child.dataset.itemId) === id);
  assert.deepEqual(position(el), pos, 'Adding another desktop item must not move ' + id);
}
values.set('desktop-icon-pos-old', JSON.stringify({ left: 350, top: 250 }));
state.buildDesktopIcons();
assert.deepEqual(position(desktop.children.find(el => el.dataset.itemId === 'old')), [350, 250],
  'A dragged position is preserved on rebuild');
state.cleanUpDesktopBySort('name');
const sortedOld = position(desktop.children.find(el => el.dataset.itemId === 'old'));
assert.notDeepEqual(sortedOld, [350, 250], 'Sort intentionally moves existing icons');
state.buildDesktopIcons();
assert.deepEqual(position(desktop.children.find(el => el.dataset.itemId === 'old')), sortedOld,
  'Rebuilds preserve the sorted position');

console.log('Desktop icon placement preserves existing positions and handles overflow.');
