const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const state = {};
vm.createContext(state);
vm.runInContext(fs.readFileSync(__dirname + '/apps/point-cloud-renderer.js', 'utf8'), state);
let builds = 0, depthMap = null;
const render = state.createPointCloudRenderer((pixels, width, height, density) => {
  builds++;
  return [{ x: width/4, y: height/4, r: 255, g: 100, b: 30 },
    { x: width*3/4, y: height*3/4, r: 10, g: 200, b: density }];
}, () => ({ map:depthMap, key:'image' }));
const options = { density:60, rotH:0, rotV:0, panX:0, panY:0, zoom:100, dotSize:1 };
const count = data => {
  let n = 0;
  for(let i=0;i<data.length;i+=4) if(data[i] || data[i+1] || data[i+2]) n++;
  return n;
};
const input = () => new Uint8ClampedArray(100 * 100 * 4).fill(255);
const preview = input();
render(preview,100,100,options,'layer');
assert.equal(count(preview),2);
const large = new Uint8ClampedArray(2500 * 2500 * 4);
render(large,2500,2500,options,'layer',true);
assert.equal(builds,1,'Export reuses the same geometry instead of creating a denser cloud');
assert.equal(count(large),2,'One-pixel dots stay one pixel at 2500px rather than being enlarged');
for(const coordinate of [625,1875]) assert(large[(coordinate*2500+coordinate)*4+1] > 0);
const thick = input();
render(thick,100,100,{...options,dotSize:2},'layer');
assert.equal(builds,1,'Dot size changes do not rebuild geometry');
assert.equal(count(thick),8,'Two two-pixel-square dots cover exactly 8 pixels');
const legacy = input();
render(legacy,100,100,{...options,dotSize:6},'layer');
assert.equal(builds,1,'Clamping legacy dot size preserves cached geometry');
assert.equal(count(legacy),8,'Saved larger dot sizes are clamped to two pixels');
render(input(),100,100,{...options,density:80},'layer');
assert.equal(builds,2,'Density remains independent of dot size and invalidates geometry');
depthMap = {};
render(input(),100,100,{...options,density:80},'layer');
assert.equal(builds,3,'New depth data invalidates cached geometry');
const changed = input(); changed[0] = 0;
render(changed,100,100,{...options,density:80},'layer');
assert.equal(builds,4,'Artwork changes invalidate cached geometry');
render(input(),100,100,options,'another-layer');
assert.equal(builds,5,'Layers keep independent cloud geometry');
render(large,2500,2500,options,'another-layer',true);
assert.equal(builds,5);
for(const property of ['rotH','rotV','panX','panY','zoom']){
  const before = builds;
  render(input(),100,100,{...options,[property]:options[property]+10},'another-layer');
  assert.equal(builds,before+1,property + ' invalidates cached geometry');
}
console.log('Point Cloud native one-pixel dots, independent sizing and cached geometry passed.');
