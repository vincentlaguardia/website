const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/apps/rld/index.html', 'utf8');
const start = html.indexOf('  function paintCombinedPreview(){');
const end = html.indexOf('\n  function switchDoc(', start);
let zoom = 90, slide = 0;
const transforms = [], scenes = [];
const ctx = { save() {}, restore() {}, translate: (x, y) => transforms.push([x, y]), scale: (x, y) => transforms.push([x, y]) };
const state = {
  window: { devicePixelRatio: 1 },
  $: id => id === 'canvas-panel' ? { clientWidth: 1000, clientHeight: 800 } : { value: id === 'zoom-slider' ? zoom : slide },
  previewCanvas: { getContext: () => ctx },
  lastScene: { width: 700 }, lastSceneS: 700,
  desktopNavigation: { pan: { x: 0, y: 0 } },
  paintShelfScene: (...args) => scenes.push(args)
};
vm.createContext(state);
vm.runInContext('let combinedLayout;\n' + html.slice(start, end), state);
for (const fraction of [0, 100]) {
  slide = fraction;
  zoom = 90; state.paintCombinedPreview();
  const base = scenes.at(-1);
  const layout = vm.runInContext('({...combinedLayout})', state);
  zoom = 180; state.paintCombinedPreview();
  assert.deepEqual(scenes.at(-1), base, 'Camera zoom leaves scene geometry and wall dimensions unchanged');
  assert.deepEqual(transforms.slice(-2), [[-500, -400], [2, 2]]);
  const close = vm.runInContext('({...combinedLayout})', state);
  assert.equal(close.side, layout.side * 2);
  assert.equal(close.x0, layout.x0 * 2 - 500);
}
zoom = 25; state.paintCombinedPreview();
assert(scenes.at(-1)[1] * zoom / 90 >= 1000, 'Zooming out still fills the viewport');
assert(scenes.at(-1)[2] * zoom / 90 >= 800);
for (const dpr of [1, 2]) {
  state.window.devicePixelRatio = dpr;
  for (const value of [25, 90, 180, 300]) {
    zoom = value;
    state.desktopNavigation.pan = { x: 0, y: 0 };
    state.paintCombinedPreview();
    const base = scenes.at(-1);
    for (const [x, y] of [[60, 75], [-60, -75], [3000, -2500], [-3000, 2500]]) {
      state.desktopNavigation.pan = { x, y };
      state.paintCombinedPreview();
      const scene = scenes.at(-1), [tx, ty] = transforms.at(-2), scale = value / 90;
      const bounds = scene[9] || { left: 0, top: 0, right: scene[1], bottom: scene[2] };
      assert.deepEqual(scene.slice(0, 9), base.slice(0, 9), 'Pan does not change scene geometry or wall size');
      assert(tx + bounds.left * scale <= 0 && ty + bounds.top * scale <= 0, 'Wall covers the top left');
      assert(tx + bounds.right * scale >= 1000 * dpr && ty + bounds.bottom * scale >= 800 * dpr,
        'Wall covers the bottom right');
    }
  }
}

const shelfStart = html.indexOf('  function paintShelfScene(');
const shelfEnd = html.indexOf('\n  // Export: scene', shelfStart);
const calls = [];
const gradient = { addColorStop() {} };
const shelfCtx = {
  save() {}, restore() {}, beginPath() {}, clip() {},
  translate() {}, rect: (...args) => calls.push(['rect', ...args]),
  fillRect: (...args) => calls.push(['fillRect', ...args]),
  drawImage: (...args) => calls.push(['drawImage', ...args]),
  createLinearGradient: () => gradient,
  createPattern: (wall, repeat) => { calls.push(['pattern', wall, repeat]); return {}; }
};
const wall = {};
const shelfState = {
  getConcreteWall: (...args) => { calls.push(['wall', ...args]); return wall; },
  previewCanvas: { classList: { contains: () => false } },
  WALL_SHADOW_DX: 0.025, WALL_SHADOW_DY: 0.012
};
vm.createContext(shelfState);
vm.runInContext(html.slice(shelfStart, shelfEnd), shelfState);
shelfState.paintShelfScene(shelfCtx, 1000, 800, { width: 700 }, 700, 1, 150, 600, 0,
  { left: -500, top: -300, right: 1400, bottom: 1200 });
assert.deepEqual(calls[0], ['wall', 1000, 800, 700], 'Pan does not enlarge the cached texture');
assert.deepEqual(calls[1], ['pattern', wall, 'repeat']);
assert.deepEqual(calls[2], ['fillRect', -500, -300, 1900, 1500], 'Tiled wall covers the visible bounds');
assert(calls.some(call => call[0] === 'rect' && call[1] === -500 && call[3] === 1900),
  'Shelf extends across the visible bounds');
console.log('RLD camera zoom and pan preserve scene geometry and viewport coverage.');
