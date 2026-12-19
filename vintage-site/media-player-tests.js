const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
function extract(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first);
  return html.slice(first, last);
}
let now = 1000;
const list = {
  rows: [],
  set innerHTML(value) { this.rows = []; },
  appendChild(row) { this.rows.push(row); },
  querySelectorAll() { return this.rows; }
};
function makeRow() {
  const row = { dataset: {}, listeners: {}, className: '' };
  row.classList = {
    toggle(name, enabled) {
      const classes = new Set(row.className.split(' '));
      if (enabled) classes.add(name); else classes.delete(name);
      row.className = [...classes].filter(Boolean).join(' ');
    },
    contains(name) { return row.className.split(' ').includes(name); }
  };
  row.addEventListener = (name, fn) => { row.listeners[name] = fn; };
  return row;
}
const audio = {
  src: 'first.mp3', paused: false, plays: 0, pauses: 0,
  play() { this.plays++; this.paused = false; return Promise.resolve(); },
  pause() { this.pauses++; this.paused = true; }
};
const state = {
  items: {
    a: { name: 'first', file: 'first.mp3', type: 'audio' },
    b: { name: 'second', file: 'second.mp3', type: 'audio' },
    c: { name: 'third', file: 'third.mp3', type: 'audio' }
  },
  document: { getElementById: () => list, createElement: makeRow },
  mpAudio: audio,
  Date: { now: () => now },
  mpUpdateProgress() {}, mpSetNowPlaying() {}, mpUpdateTrackArt() {},
  mpSetRecordPlaying() {}, mpEnsureAudioReady() {}, mpFormatTime() { return '0:00'; },
  mpPreloadDurations() {}
};
vm.createContext(state);
vm.runInContext(`
  let mpPlaylist = ['a', 'b'], mpIndex = 0, mpSelectedTrackId = 'a';
  let mpLastTouchTap = null, mpLastTouchActivation = null, mpDurations = {};
` + extract('function mpSelectTrack(', '\nfunction mpInitAudioGraph(') +
  extract('function mpLoadTrack(', '\nfunction mpRenderEqBands(') +
  extract('function mpAddTrackToPlaylist(', '\nfunction mpPreloadDurations('), state);
function value(expr) { return vm.runInContext(expr, state); }
function row(id) { return list.rows.find(item => item.dataset.trackId === id); }
function tap(id, x = 10, endX = x) {
  const target = row(id);
  const touch = { clientX: x, clientY: 10 };
  target.listeners.touchstart({ touches: [touch] });
  let prevented = false;
  target.listeners.touchend({
    changedTouches: [{ clientX: endX, clientY: 10 }],
    preventDefault() { prevented = true; }
  });
  return prevented;
}
state.mpRenderPlaylist();
row('b').listeners.click();
assert.equal(audio.src, 'first.mp3');
assert.equal(audio.paused, false);
assert.equal(audio.plays, 0);
assert(row('b').classList.contains('active'));
assert(!row('a').classList.contains('active'));
assert.equal(value('mpIndex'), 0);
row('b').listeners.dblclick();
assert.equal(audio.src, 'second.mp3');
assert.equal(audio.plays, 1);
assert.equal(value('mpIndex'), 1);
row('a').listeners.click();
state.mpPlaySelected();
assert.equal(audio.src, 'first.mp3');
assert.equal(audio.plays, 2);
state.mpPlaySelected();
assert.equal(audio.plays, 2, 'Play does not restart a playing track');
state.mpTogglePlay();
assert(audio.paused);
state.mpPlaySelected();
assert(!audio.paused);
assert.equal(audio.plays, 3, 'Play resumes the current track');
row('b').listeners.click();
state.mpAddTrackToPlaylist('c');
assert.equal(value('mpPlaylist[mpIndex]'), 'a', 'Adding a track preserves the current track');
assert(row('b').classList.contains('active'), 'Selection survives playlist refresh');
state.mpPlaySelected();
assert.equal(audio.src, 'second.mp3');
assert.equal(value('mpPlaylist[mpIndex]'), 'b');
now += 1000;
assert.equal(tap('a'), false);
assert.equal(audio.src, 'second.mp3', 'One tap only selects');
assert(row('a').classList.contains('active'));
now += 200;
assert.equal(tap('a'), true);
assert.equal(audio.src, 'first.mp3');
const plays = audio.plays;
row('a').listeners.dblclick();
assert.equal(audio.plays, plays, 'Synthetic double-click does not play twice');
now += 1000;
tap('b', 10, 30);
now += 200;
tap('b');
assert.equal(audio.src, 'first.mp3', 'Scrolling followed by a tap does not activate');
console.log('Media player selection, play controls, double-click, double-tap and playlist updates passed.');
