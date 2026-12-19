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
console.log('RLD camera zoom preserves scene proportions and viewport coverage.');
