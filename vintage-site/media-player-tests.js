const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const start = html.indexOf('function mpAddTrackToPlaylist(');
const end = html.indexOf('\nfunction mpPreloadDurations(', start);
assert(start >= 0 && end > start, 'Missing media player playlist function');

let renders = 0;
let preloads = 0;
const state = {
  items: {
    first: { type: 'audio' },
    selected: { type: 'audio' },
    added: { type: 'audio' },
    folder: { type: 'folder' }
  },
  mpPlaylist: ['first', 'selected'],
  mpIndex: 1,
  mpRenderPlaylist() { renders++; },
  mpPreloadDurations() { preloads++; }
};
vm.createContext(state);
vm.runInContext(html.slice(start, end), state);

state.mpAddTrackToPlaylist('added');
assert.deepEqual(state.mpPlaylist, ['added', 'first', 'selected']);
assert.equal(state.mpIndex, 2);
assert.equal(state.mpPlaylist[state.mpIndex], 'selected', 'Prepending preserves the selected track');
assert.equal(renders, 1);
assert.equal(preloads, 1);

state.mpAddTrackToPlaylist('selected');
assert.equal(state.mpIndex, 2, 'Adding a duplicate does not move the selection');
assert.equal(renders, 2);
assert.equal(preloads, 1);

state.mpAddTrackToPlaylist('folder');
state.mpAddTrackToPlaylist('missing');
state.mpAddTrackToPlaylist(null);
assert.equal(state.mpIndex, 2, 'Invalid items do not move the selection');
assert.equal(renders, 2);
assert.equal(preloads, 1);

state.mpPlaylist = ['first'];
state.mpIndex = -1;
state.mpAddTrackToPlaylist('added');
assert.deepEqual(state.mpPlaylist, ['added', 'first']);
assert.equal(state.mpIndex, -1, 'Prepending without a selection keeps it unselected');

console.log('Media player playlist checks passed.');
