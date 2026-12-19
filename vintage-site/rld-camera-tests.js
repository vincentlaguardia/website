const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/apps/rld/index.html', 'utf8');
const start = html.indexOf('  function paintCombinedPreview(){');
const end = html.indexOf('\n  function switchDoc(', start);
let zoom = 90, slide = 0;
const transforms = [], scenes = [];
const ctx = { save() {}, restore() {}, translate: (x, y) => transforms.push([x, y]), scale: (x, y) => transforms.push([x, y]), drawImage: (...args) => scenes.push(args) };
const state = {
  window: { devicePixelRatio: 1 },
  $: id => id === 'canvas-panel' ? { clientWidth: 1000, clientHeight: 800 } : { value: id === 'zoom-slider' ? zoom : slide },
  previewCanvas: { getContext: () => ctx, classList: { contains: () => false } },
  lastScene: { width: 700 }, lastSceneS: 700,
  desktopNavigation: { pan: { x: 0, y: 0 } },
};
vm.createContext(state);
vm.runInContext('let combinedLayout;\n' + html.slice(start, end), state);
for (const fraction of [0, 100]) {
  slide = fraction;
  state.lastScene.width = 700 * (1 + fraction / 100 * 0.65);
  zoom = 90; state.paintCombinedPreview();
  const base = scenes.at(-1);
  const layout = vm.runInContext('({...combinedLayout})', state);
  zoom = 180; state.paintCombinedPreview();
  assert.deepEqual(scenes.at(-1), base, 'Camera zoom leaves the source artwork geometry unchanged');
  assert.deepEqual(transforms.at(-1), [2, 2]);
  const close = vm.runInContext('({...combinedLayout})', state);
  assert.equal(close.side, layout.side * 2);
  assert(Math.abs(close.x0 + close.side/2 - layout.x0 - layout.side/2) < 1e-9, 'Jacket center stays anchored while zooming');
  assert(Math.abs(close.top + close.side/2 - layout.top - layout.side/2) < 1e-9);
}
zoom = 25; state.paintCombinedPreview();
const small = vm.runInContext('({...combinedLayout})', state);
zoom = 90; state.paintCombinedPreview();
const normal = vm.runInContext('({...combinedLayout})', state);
assert(Math.abs(small.side / normal.side - 25/90) < 1e-9);
assert(Math.abs(small.x0 + small.side/2 - normal.x0 - normal.side/2) < 1e-9);
assert(Math.abs(small.top + small.side/2 - normal.top - normal.side/2) < 1e-9);
console.log('RLD artwork zoom preserves proportions and its anchored center.');
