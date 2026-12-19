const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
for (const app of ['echo-trail', 'rld']) {
  const html = fs.readFileSync(__dirname + '/apps/' + app + '/index.html', 'utf8');
  const start = html.indexOf('  function buildPointCloudBase(');
  const end = html.indexOf('\n  // ---------- Vending Machine', start);
  const state = { PC_DEPTH: { map: null } };
  vm.createContext(state);
  const values = { 'splat-density':60, 'splat-rot-h':17, 'splat-rot-v':23,
    'splat-move-x':20, 'splat-move-y':-10, 'splat-zoom':150, 'splat-dot-size':4 };
  state.rowVal = id => values[id];
  state.pcPanValue = () => 3;
  const optionsStart = html.indexOf('      splat:{');
  const optionsEnd = html.indexOf('\n      distort:', optionsStart);
  const options = vm.runInContext('(' + html.slice(optionsStart, optionsEnd).replace('splat:', '').trim().replace(/,$/, '') + ')', state);
  assert.equal(options.panX,23,app + ': Move X is included in Point Cloud options');
  assert.equal(options.panY,-7,app + ': Move Y is included in Point Cloud options');
  assert.equal(options.zoom,150,app + ': effect zoom reaches Point Cloud');
  assert.equal(options.dotSize,4,app + ': dot size reaches Point Cloud');
  vm.runInContext(fs.readFileSync(__dirname + '/apps/point-cloud-renderer.js', 'utf8') + '\n' + html.slice(start, end) +
    '\nconst renderer = createPointCloudRenderer(buildPointCloud, () => ({map:PC_DEPTH.map}));' +
    '\nfunction applyPointCloud(data,w,h,density,rotH,rotV,x,y,zoom){ renderer(data,w,h,{density,rotH,rotV,panX:x,panY:y,zoom,dotSize:1}); }', state);
  const width = 120, height = 120;
  const render = (zoom, x = 0, y = 0) => {
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    state.applyPointCloud(data, width, height, 120, 0, 0, x, y, zoom);
    const points = [];
    for (let py = 0; py < height; py++) for (let px = 0; px < width; px++) {
      if (data[(py * width + px) * 4] > 0) points.push([px, py]);
    }
    return points;
  };
  const small = render(25), normal = render(50), moved = render(25, 20, -20);
  const bounds = points => {
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  };
  const a = bounds(small), b = bounds(normal), c = bounds(moved);
  assert(b[1] - b[0] > (a[1] - a[0]) * 1.8, app + ': zoom changes cloud size');
  assert.equal(c[0] - a[0], 12, app + ': X moves the cloud horizontally');
  assert.equal(c[2] - a[2], -12, app + ': Y moves the cloud vertically');
  for (const id of ['splat-dot-size', 'splat-zoom', 'splat-move-x', 'splat-move-y']) {
    assert(html.includes('id="' + id + '"'), app + ': visible slider ' + id);
    assert(html.includes("'" + id + "'"), app + ': wired slider ' + id);
  }
}
console.log('Point Cloud zoom and axis positioning passed in Echo Trail and RLD.');
