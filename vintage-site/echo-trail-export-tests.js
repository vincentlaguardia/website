const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(__dirname + '/apps/echo-trail/index.html', 'utf8');
const extract = name => {
  const start = html.indexOf('  function ' + name + '(');
  const asyncStart = html.indexOf('  async function ' + name + '(');
  const first = start >= 0 ? start : asyncStart;
  const next = html.indexOf('\n  function ', first + 1), nextAsync = html.indexOf('\n  async function ', first + 1);
  return html.slice(first, Math.min(...[next, nextAsync].filter(index => index >= 0)));
};

function fixture({ pointCloud = true, threeD = true, pending = false, picker = true } = {}) {
  const events = [], snapshots = [], delayed = [], downloads = [];
  const preview = { classList: { contains: () => pointCloud } };
  const original = { width: 2500, height: 1250 };
  const options = { splat: { rotH: 17, rotV: 9, panX: 12, panY: -7 } };
  const blob = { type: 'image/png' };
  const state = {
    window: { isSecureContext: true },
    originalCanvas: original, previewCanvas: preview, renderPending: pending,
    view3d: () => threeD,
    doRender: () => events.push('refresh'),
    getOpts: () => options,
    renderToCanvas(src, dest, opts) { events.push('full-render'); assert.equal(src, original); assert.equal(opts, options); },
    LOOP: { stored: true, mode: 'play' },
    loopExport() { throw new Error('File export must not become an animation'); },
    alert(message) { throw new Error(message); },
    URL: { createObjectURL: () => 'blob:export', revokeObjectURL: () => events.push('revoke') },
    setTimeout(callback, milliseconds) { delayed.push({ callback, milliseconds }); },
    document: {
      createElement(tag) {
        if (tag === 'canvas') {
          const context = { drawImage: (...args) => { snapshots.push({ args, smoothing: context.imageSmoothingEnabled }); events.push('snapshot'); } };
          return { getContext: () => context, toBlob(callback) { events.push('encode'); callback(blob); } };
        }
        return { click() { downloads.push(this.download); } };
      },
      body: { appendChild() {}, removeChild() {} }
    }
  };
  if (picker) state.window.showSaveFilePicker = async () => {
    assert.deepEqual(events, [], 'Open the native picker before rendering or asynchronous encoding');
    events.push('picker');
    return { createWritable: async () => ({
      write: async value => { assert.equal(value, blob); events.push('write'); },
      close: async () => events.push('close')
    }) };
  };
  vm.createContext(state);
  vm.runInContext(['timestampTag', 'renderOutputCanvas', 'canvasToBlob', 'savePNGToDisk'].map(extract).join('\n'), state);
  return { state, events, snapshots, delayed, downloads, preview };
}

(async () => {
  const cloud = fixture();
  await cloud.state.savePNGToDisk();
  assert.deepEqual(cloud.events, ['picker', 'snapshot', 'encode', 'write', 'close']);
  assert.equal(cloud.snapshots[0].args[0], cloud.preview, 'Save the visible 3D state');
  assert.deepEqual(cloud.snapshots[0].args.slice(1), [0, 0, 2500, 1250]);
  assert.equal(cloud.snapshots[0].smoothing, false, 'Point Cloud retains hard-edged dots');

  const rodeo = fixture({ pointCloud: false, pending: true });
  await rodeo.state.savePNGToDisk();
  assert.deepEqual(rodeo.events, ['picker', 'refresh', 'snapshot', 'encode', 'write', 'close']);
  assert.equal(rodeo.snapshots[0].smoothing, true, 'Rodeo remains smoothly resampled');

  const fallback = fixture({ picker: false });
  await fallback.state.savePNGToDisk();
  assert.equal(fallback.downloads.length, 1);
  assert.match(fallback.downloads[0], /\.png$/);
  assert(!fallback.events.includes('revoke'), 'Keep the download URL alive until the browser can consume it');
  assert.equal(fallback.delayed[0].milliseconds, 10000);
  fallback.delayed[0].callback();
  assert(fallback.events.includes('revoke'));

  const cancelled = fixture();
  cancelled.state.window.showSaveFilePicker = async () => { throw Object.assign(new Error('Cancelled'), { name: 'AbortError' }); };
  await cancelled.state.savePNGToDisk();
  assert.deepEqual(cancelled.events, []);
  assert.deepEqual(cancelled.downloads, []);

  const denied = fixture();
  denied.state.window.showSaveFilePicker = async () => { throw new Error('Permission denied'); };
  await assert.rejects(denied.state.savePNGToDisk(), /Permission denied/);
  assert.deepEqual(denied.downloads, [], 'Do not bypass picker errors with a download');

  const flat = fixture({ pointCloud: false, threeD: false });
  await flat.state.savePNGToDisk();
  assert.deepEqual(flat.events, ['picker', 'full-render', 'encode', 'write', 'close']);
  const disabledCloud = fixture({ pointCloud: true, threeD: false, pending: true });
  disabledCloud.state.doRender = () => {
    disabledCloud.events.push('refresh');
    disabledCloud.preview.classList.contains = () => false;
  };
  await disabledCloud.state.savePNGToDisk();
  assert.deepEqual(disabledCloud.events, ['picker', 'refresh', 'full-render', 'encode', 'write', 'close'],
    'Turning off Point Cloud restores full-resolution flat artwork export');
  console.log('Echo Trail exports still 3D PNGs with native picker ordering, safe downloads and cancellation.');
})().catch(error => { console.error(error); process.exitCode = 1; });
