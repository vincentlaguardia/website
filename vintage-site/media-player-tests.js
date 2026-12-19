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
const positionState = {
  window: { innerWidth: 1280, innerHeight: 900, matchMedia: () => ({ matches: false }) },
  IS_NESTED_PAGE: false,
  DESKTOP_TASKBAR_HEIGHT: 30, DESKTOP_TASKBAR_GAP: 4
};
vm.createContext(positionState);
vm.runInContext(extract('function mediaPlayerDefaultPosition(', '\nfunction desktopIconPlacementBounds('), positionState);
assert.equal(positionState.mediaPlayerDefaultPosition().top, 187.5, 'Desktop player starts another 20px higher');
assert.equal(positionState.desktopMediaPlayerExclusionRect().top, 169.5, 'Desktop icon exclusion follows the player');
positionState.window.matchMedia = () => ({ matches: true });
assert.equal(positionState.mediaPlayerDefaultPosition().top, 247.5, 'Mobile player position is unchanged');
positionState.window.innerHeight = 600;
positionState.window.matchMedia = () => ({ matches: false });
assert.equal(positionState.mediaPlayerDefaultPosition().top, 0, 'Position remains on screen at short heights');
const connections = [];
const gainNode = { gain: { value: 1 }, connect: target => connections.push(target) };
const sourceNode = { connect: target => connections.push(target) };
const analyser = { connect: target => connections.push(target) };
const graphState = {
  window: { AudioContext: class {
    constructor() { this.destination = {}; }
    createMediaElementSource() { return sourceNode; }
    createAnalyser() { return analyser; }
    createGain() { return gainNode; }
  } },
  audioCtx: null, mpSourceNode: null, mpAnalyser: null, mpVolumeNode: null,
  mpSystemVolume: 0.35, mpAudio: { volume: 1 }, EQ_BANDS: [], mpEqGains: {}, mpFilters: {},
  console
};
vm.createContext(graphState);
vm.runInContext(extract('function mpInitAudioGraph(', '\nfunction mpLoadTrack('), graphState);
graphState.mpInitAudioGraph();
assert.equal(gainNode.gain.value, 0.35, 'Audio graph honors volume selected before playback');
assert(connections.includes(gainNode) && connections.includes(graphState.audioCtx.destination),
  'Playback routes through the master volume gain');
assert.equal(graphState.mpAudio.volume, 1, 'Media element stays at unity gain');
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
  src: 'first.mp3', paused: false, currentTime: 0, plays: 0, pauses: 0,
  play() { this.plays++; this.paused = false; return Promise.resolve(); },
  pause() { this.pauses++; this.paused = true; }
};
let recordPlaying = null, progressUpdates = 0;
const state = {
  items: {
    a: { name: 'first', file: 'first.mp3', type: 'audio' },
    b: { name: 'second', file: 'second.mp3', type: 'audio' },
    c: { name: 'third', file: 'third.mp3', type: 'audio' }
  },
  document: { getElementById: () => list, createElement: makeRow },
  mpAudio: audio,
  Date: { now: () => now },
  mpUpdateProgress() { progressUpdates++; },
  mpSetNowPlaying() {}, mpUpdateTrackArt() {},
  mpSetRecordPlaying(playing) { recordPlaying = playing; }, mpEnsureAudioReady() {}, mpFormatTime() { return '0:00'; },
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
audio.currentTime = 27;
const updatesBeforePause = progressUpdates;
state.mpPause();
assert(audio.paused, 'Pause pauses playback');
assert.equal(audio.currentTime, 27, 'Pause preserves the current position');
assert.equal(recordPlaying, false, 'Pause stops the record animation');
assert.equal(progressUpdates, updatesBeforePause, 'Pause does not reset progress');
assert.equal(audio.src, 'first.mp3');
assert.equal(value('mpSelectedTrackId'), 'a');
state.mpPlaySelected();
assert(!audio.paused);
assert.equal(audio.plays, 3, 'Play resumes the paused track');
assert.equal(audio.currentTime, 27, 'Play resumes from the paused position');
row('b').listeners.click();
audio.currentTime = 12;
state.mpPause();
assert.equal(audio.currentTime, 12);
assert.equal(value('mpSelectedTrackId'), 'b', 'Pause preserves a different selection');
assert.equal(audio.src, 'first.mp3', 'Pause does not load the selection');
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
