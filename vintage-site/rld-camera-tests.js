const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/apps/rld/index.html', 'utf8');
const start = html.indexOf('  function paintCombinedPreview(){');
const end = html.indexOf('\n  function switchDoc(', start);
let zoom = 90, slide = 0;
const transforms = [], scenes = [];
let clears = 0, resizes = 0;
const ctx = { save() {}, restore() {}, clearRect() { clears++; }, translate: (x, y) => transforms.push([x, y]), scale: (x, y) => transforms.push([x, y]), drawImage: (...args) => scenes.push(args) };
const canvas = { getContext: () => ctx, classList: { contains: () => false } };
for (const dimension of ['width', 'height']) {
  let value = 0;
  Object.defineProperty(canvas, dimension, { get: () => value, set: next => { value = next; resizes++; } });
}
const state = {
  window: { devicePixelRatio: 1 },
  $: id => id === 'canvas-panel' ? { clientWidth: 1000, clientHeight: 800 } : { value: id === 'zoom-slider' ? zoom : slide },
  previewCanvas: canvas,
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
assert.equal(resizes, 2, 'Navigation reuses the viewport canvas backing store');
assert.equal(clears, scenes.length - 1, 'Subsequent frames clear the existing canvas');

const frames = [], label = {};
let paints = 0;
const navigation = {
  $: () => label,
  requestAnimationFrame: callback => frames.push(callback),
  paintCombinedPreview() { paints++; },
  scheduleRender() { throw new Error('Navigation must not rerun effects'); }
};
vm.createContext(navigation);
const extract = name => {
  const first = html.indexOf('  function ' + name + '(');
  return html.slice(first, html.indexOf('\n  function ', first + 1));
};
vm.runInContext('let docMode = "combined", combinedPreviewPending = false;\n' +
  extract('scheduleCombinedPreview') + '\n' + extract('setZoom'), navigation);
for (let i = 0; i < 100; i++) navigation.setZoom(90 + i);
assert.equal(frames.length, 1, 'A burst of zoom input schedules only one preview frame');
assert.equal(label.textContent, '189%');
frames.shift()();
assert.equal(paints, 1);
navigation.setZoom(90);
vm.runInContext('docMode = "label"', navigation);
frames.shift()();
assert.equal(paints, 1, 'Leaving Both cancels its queued preview repaint');
console.log('RLD artwork zoom preserves proportions and its anchored center.');
