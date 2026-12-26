const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(__dirname + '/chat.js', 'utf8');
const docs = fs.readFileSync(__dirname + '/SHARED-MEDIA-ROOM.md', 'utf8');

assert.match(source, /trystero@0\.21\.5\/nostr/);
assert.match(source, /vincentlaguardia-website-chat-media/);
assert.match(source, /room\.addStream\(stream, null, \{ kind \}\)/);
assert.match(source, /mediaRoom\.removeStream\(stream\)/);
assert.match(source, /room\.onPeerStream/);
assert.match(source, /room\.onPeerLeave/);
assert.match(source, /localMedia\.forEach\(\(stream, kind\) => room\.addStream\(stream, id, \{ kind \}\)\)/);
assert.match(source, /ids\.length <= 6/);
assert.match(source, /The room is full \(six participants maximum\)/);
assert.match(source, /navigator\.mediaDevices\.getUserMedia/);
assert.match(source, /Enable audio playback/);
assert.match(source, /Public room: other participants may hear, see, and record broadcasts/);
assert.match(source, /window\.addEventListener\('pagehide'/);
assert.match(docs, /public, peer-to-peer voice and video room/);
assert.match(docs, /can hear, see, or record broadcasts/);
assert.match(docs, /no guarantee of privacy, moderation, availability, or connection quality/);

function createRoom() {
  const actions = new Map();
  const handlers = {};
  const peers = {};
  let leaveCount = 0;
  const room = {
    makeAction(type) {
      const action = {
        send: (value, target) => { action.sent.push({ value, target }); },
        onMessage: null,
        sent: []
      };
      actions.set(type, action);
      return [action.send, fn => { action.onMessage = fn; }, () => {}];
    },
    onPeerJoin(fn) { handlers.join = fn; },
    onPeerLeave(fn) { handlers.leave = fn; },
    onPeerStream(fn) { handlers.stream = fn; },
    getPeers() { return peers; },
    leave() { leaveCount++; return Promise.resolve(); },
    actions,
    handlers,
    peers,
    get leaveCount() { return leaveCount; }
  };
  return room;
}

function loadChat(id = 'local-peer', joinedAt = Date.now(), loggedIn = false) {
  const rooms = new Map();
  const listeners = {};
  const mediaElements = [];
  let captureRequests = 0;
  const document = {
    head: { appendChild() {} },
    body: { appendChild(element) { mediaElements.push(element); } },
    createElement(tag) {
      return {
        tag, textContent: '', play() { return Promise.resolve(); }, pause() {},
        remove() { const index = mediaElements.indexOf(this); if (index >= 0) mediaElements.splice(index, 1); }
      };
    },
    querySelector() { return null; }
  };
  const context = {
    document,
    window: { chatMediaLoginSucceeded: loggedIn, addEventListener(type, fn) { listeners[type] = fn; } },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    navigator: { mediaDevices: { async getUserMedia() { captureRequests++; throw new Error('unexpected automatic capture'); } } },
    MediaStream: class { constructor(tracks) { this.tracks = tracks; } },
    selfId: id,
    joinRoom(config, roomId) {
      if (roomId === 'public-room') {
        assert.equal(config.appId, 'vincentlaguardia-website-chat-media', 'media uses a distinct room from text chat');
      }
      const room = createRoom();
      rooms.set(roomId, room);
      return room;
    },
    openWindows: {},
    console,
    setTimeout,
    clearTimeout,
    Date: { now: () => joinedAt },
    Map,
    Promise
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync(__dirname + '/apps/color-effects.js', 'utf8'), context, { filename: 'color-effects.js' });
  vm.runInContext(source.replace(/^import .*;\s*$/gm, ''), context, { filename: 'chat.js' });
  return { context, rooms, listeners, mediaElements, get captureRequests() { return captureRequests; } };
}

(async () => {
  const delayedLogin = loadChat('delayed', Date.now(), true);
  assert(delayedLogin.rooms.has('public-room'), 'a login before module initialization starts the room');
  delayedLogin.listeners.pagehide();

  const instance = loadChat();
  instance.context.window.startChatMedia();
  const room = instance.rooms.get('public-room');
  assert(room, 'successful login starts a separate media room');
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(instance.captureRequests, 0, 'joining as a listener does not request device access');

  const sixParticipants = loadChat('sixth-peer');
  sixParticipants.context.window.startChatMedia();
  const sixRoom = sixParticipants.rooms.get('public-room');
  for (let i = 0; i < 5; i++) {
    const id = 'incumbent-' + i;
    sixRoom.peers[id] = {};
    sixRoom.actions.get('roster').onMessage({ name: id, joinedAt: 1 }, id);
  }
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(sixRoom.leaveCount, 0, 'six participants including the local listener fit the cap');

  for (let i = 0; i < 6; i++) {
    const id = 'established-' + i;
    room.peers[id] = {};
    room.actions.get('roster').onMessage({ name: 'Visitor ' + i, joinedAt: 1 }, id);
    room.handlers.join(id);
  }
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(room.leaveCount, 1, 'a seventh participant leaves after the cooperative cap check');

  const contenderA = loadChat('joiner-a', 5000);
  const contenderB = loadChat('joiner-b', 5000);
  contenderA.context.window.startChatMedia();
  contenderB.context.window.startChatMedia();
  const roomA = contenderA.rooms.get('public-room');
  const roomB = contenderB.rooms.get('public-room');
  for (let i = 0; i < 5; i++) {
    const id = 'shared-incumbent-' + i;
    roomA.peers[id] = {};
    roomB.peers[id] = {};
    roomA.actions.get('roster').onMessage({ name: id, joinedAt: 1 }, id);
    roomB.actions.get('roster').onMessage({ name: id, joinedAt: 1 }, id);
  }
  roomA.peers['joiner-b'] = {};
  roomB.peers['joiner-a'] = {};
  roomA.actions.get('roster').onMessage({ name: 'B', joinedAt: 5000 }, 'joiner-b');
  roomB.actions.get('roster').onMessage({ name: 'A', joinedAt: 5000 }, 'joiner-a');
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(roomA.leaveCount, 0, 'the first simultaneous arrival is admitted');
  assert.equal(roomB.leaveCount, 1, 'the later simultaneous arrival retries after the full-room response');

  const buffered = loadChat();
  buffered.context.window.getSystemVolume = () => 0;
  buffered.context.window.startChatMedia();
  const bufferedRoom = buffered.rooms.get('public-room');
  const track = { id: 'remote-audio', readyState: 'live' };
  const stream = { getAudioTracks: () => [track], getVideoTracks: () => [] };
  bufferedRoom.peers.remote = {};
  bufferedRoom.handlers.stream(stream, 'departed', { kind: 'audio' });
  bufferedRoom.handlers.leave('departed');
  bufferedRoom.handlers.stream(stream, 'remote', { kind: 'audio' });
  assert.equal(buffered.mediaElements.length, 0, 'streams are not played before admission');
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(buffered.mediaElements.length, 1, 'buffered audio starts after admission');
  assert.equal(buffered.mediaElements[0].volume, 0, 'new audio uses the current system volume');
  const oldAudio = buffered.mediaElements[0];
  bufferedRoom.handlers.stream(stream, 'remote', { kind: 'audio' });
  assert.equal(buffered.mediaElements.length, 1, 'replaced audio is removed from the document');
  assert.notEqual(buffered.mediaElements[0], oldAudio);
  assert.equal(buffered.mediaElements[0].volume, 0, 'replacement audio uses the current system volume');
  buffered.context.window.getSystemVolume = () => 0.4;
  bufferedRoom.handlers.stream(stream, 'remote', { kind: 'audio' });
  assert.equal(buffered.mediaElements[0].volume, 0.4, 'later replacements use the updated volume');
  bufferedRoom.handlers.leave('remote');
  assert.equal(buffered.mediaElements.length, 0, 'leaving peers release their audio element');

  const rejected = loadChat();
  rejected.context.window.startChatMedia();
  const rejectedRoom = rejected.rooms.get('public-room');
  rejectedRoom.handlers.stream(stream, 'departed', { kind: 'audio' });
  rejectedRoom.handlers.leave('departed');
  for (let i = 0; i < 6; i++) {
    const id = 'existing-' + i;
    rejectedRoom.peers[id] = {};
    rejectedRoom.actions.get('roster').onMessage({ name: id, joinedAt: 1 }, id);
  }
  rejectedRoom.handlers.stream(stream, 'existing-0', { kind: 'audio' });
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(rejectedRoom.leaveCount, 1);
  assert.equal(rejected.mediaElements.length, 0, 'rejected or departed streams never play');
  assert.equal(vm.runInContext('remoteMedia.size', rejected.context), 0);

  const failed = loadChat();
  failed.context.window.startChatMedia();
  const failedRoom = failed.rooms.get('public-room');
  await new Promise(resolve => setTimeout(resolve, 1250));
  const localTrack = { readyState: 'live', stop() { this.stopped = true; } };
  const localStream = { getTracks: () => [localTrack] };
  failed.context.navigator.mediaDevices.getUserMedia = async () => localStream;
  failedRoom.addStream = async () => { throw new Error('publication failed'); };
  failedRoom.removeStream = removed => { failedRoom.removed = removed; };
  await vm.runInContext("toggleLocalMedia('audio')", failed.context);
  assert.equal(failedRoom.removed, localStream, 'failed publication is removed from peers');
  assert(localTrack.stopped, 'failed publication stops capture');
  assert.equal(vm.runInContext("localMedia.has('audio')", failed.context), false);

  const live = loadChat();
  live.context.window.startChatMedia();
  const liveRoom = live.rooms.get('public-room');
  vm.runInContext('mediaAdmitted = true', live.context);
  const sent = [];
  liveRoom.addStream = async (item, target) => { sent.push({ item, target }); };
  liveRoom.removeStream = item => { liveRoom.removed = item; };
  const cameraTrack = { readyState: 'live', getSettings: () => ({ width: 2, height: 2 }), stop() { this.stopped = true; } };
  const camera = { getTracks: () => [cameraTrack], getVideoTracks: () => [cameraTrack] };
  const outputTrack = { stop() { this.stopped = true; } };
  const output = { getTracks: () => [outputTrack], getVideoTracks: () => [outputTrack] };
  live.context.navigator.mediaDevices.getUserMedia = async () => camera;
  const createElement = live.context.document.createElement;
  let processedFrames = 0;
  let canvasCount = 0;
  let failDraw = false;
  live.context.document.createElement = tag => {
    if (tag === 'video') return { readyState: 2, play: async () => {}, pause() {} };
    if (tag === 'canvas') {
      const isColor = ++canvasCount % 2 === 0;
      return {
        getContext: () => ({
          drawImage() { if (failDraw) throw new Error('draw failed'); },
          getImageData: () => ({ data: new Uint8ClampedArray(16).fill(100) }),
          putImageData() { if (!isColor) processedFrames++; }
        }),
        captureStream: () => output
      };
    }
    return createElement(tag);
  };
  await vm.runInContext("toggleLocalMedia('video')", live.context);
  assert.equal(sent[0].item, output, 'processed video is shared instead of the camera');
  assert(processedFrames > 0, 'camera frames are processed');
  assert.equal(vm.runInContext("localMedia.get('video')", live.context), output);
  liveRoom.handlers.join('late-peer');
  assert.equal(sent[1].item, output, 'late joiners receive the processed stream');
  assert.equal(sent[1].target, 'late-peer');
  vm.runInContext('videoEffects.enabled = false', live.context);
  await new Promise(resolve => setTimeout(resolve, 70));
  assert.equal(processedFrames, 1, 'turning effects off keeps video flowing without pixel processing');
  vm.runInContext('randomizeVideoEffects()', live.context);
  assert.equal(vm.runInContext('videoEffects.enabled', live.context), true);
  vm.runInContext(`
    globalThis.effectCalls = [];
    const colorEffects = globalThis.EchoColorEffects;
    const originalTopo = colorEffects.applyTopographic;
    const originalTechno = colorEffects.applyTechnochrome;
    colorEffects.applyTopographic = (...args) => { effectCalls.push(['palette', args[3].paletteName]); originalTopo(...args); };
    colorEffects.applyTechnochrome = (...args) => { effectCalls.push(['techno', args[3], args[4]]); originalTechno(...args); };
    videoEffects.palette = 'thermal';
    videoEffects.techno = true;
    videoEffects.technoA = 33;
    videoEffects.technoB = 91;
  `, live.context);
  await new Promise(resolve => setTimeout(resolve, 70));
  assert(live.context.effectCalls.some(call => call[0] === 'palette' && call[1] === 'thermal'), 'selected palette is applied to live frames');
  assert(live.context.effectCalls.some(call => call[0] === 'techno' && call[1] === 33 && call[2] === 91), 'Technochrome receives both slider values');
  vm.runInContext("effectCalls.length = 0; videoEffects.palette = 'none'; videoEffects.techno = false;", live.context);
  await new Promise(resolve => setTimeout(resolve, 70));
  assert.equal(live.context.effectCalls.length, 0, 'disabled palette and Technochrome skip both effects');
  assert.equal(sent[0].item, output, 'changing effects keeps the shared stream');
  const { applyTopographic, applyTechnochrome } = live.context.EchoColorEffects;
  const pixels = () => new Uint8ClampedArray(Array(4).fill([130, 90, 50, 255]).flat());
  const original = pixels();
  const thermal = pixels();
  applyTopographic(thermal, 2, 2, { paletteName: 'thermal', levels: 4, spacing: 14, thickness: 1, strength: 75 });
  assert.notDeepEqual(thermal, original, 'thermal palette changes frame colors');
  const techno = (a, b) => { const data = pixels(); applyTechnochrome(data, 2, 2, a, b); return data; };
  assert.notDeepEqual(techno(60, 20), techno(100, 20), 'Techno A changes the output');
  assert.notDeepEqual(techno(60, 20), techno(60, 150), 'Techno B changes the output');
  await vm.runInContext("toggleLocalMedia('video')", live.context);
  assert.equal(liveRoom.removed, output);
  assert(cameraTrack.stopped && outputTrack.stopped, 'camera and processed track both stop');

  cameraTrack.stopped = outputTrack.stopped = false;
  await vm.runInContext("toggleLocalMedia('video')", live.context);
  failDraw = true;
  await new Promise(resolve => setTimeout(resolve, 70));
  assert.equal(vm.runInContext("localMedia.has('video')", live.context), false, 'processing errors stop the failed broadcast');
  assert(cameraTrack.stopped && outputTrack.stopped, 'processing errors release both tracks');

  const fallback = loadChat();
  fallback.context.window.startChatMedia();
  const fallbackRoom = fallback.rooms.get('public-room');
  vm.runInContext('mediaAdmitted = true', fallback.context);
  fallbackRoom.addStream = async item => { fallbackRoom.shared = item; };
  fallbackRoom.removeStream = () => {};
  const fallbackTrack = { readyState: 'live', stop() { this.stopped = true; } };
  const fallbackCamera = { getTracks: () => [fallbackTrack], getVideoTracks: () => [fallbackTrack] };
  fallback.context.navigator.mediaDevices.getUserMedia = async () => fallbackCamera;
  fallback.context.document.createElement = tag => tag === 'canvas' ? { getContext: () => null } : createElement(tag);
  await vm.runInContext("toggleLocalMedia('video')", fallback.context);
  assert.equal(fallbackRoom.shared, fallbackCamera, 'unsupported processing shares the raw camera');
  assert.equal(vm.runInContext('videoProcessor', fallback.context), null);
  await vm.runInContext("toggleLocalMedia('video')", fallback.context);
  assert(fallbackTrack.stopped);

  const pending = loadChat();
  pending.context.window.startChatMedia();
  const pendingRoom = pending.rooms.get('public-room');
  vm.runInContext('mediaAdmitted = true', pending.context);
  pendingRoom.addStream = async () => { throw new Error('cancelled camera should not be shared'); };
  pendingRoom.removeStream = () => {};
  const pendingTrack = { readyState: 'live', getSettings: () => ({}), stop() { this.stopped = true; this.readyState = 'ended'; } };
  const pendingStream = { getTracks: () => [pendingTrack], getVideoTracks: () => [pendingTrack] };
  pending.context.navigator.mediaDevices.getUserMedia = async () => pendingStream;
  let releasePlay;
  let signalPlay;
  const playing = new Promise(resolve => { signalPlay = resolve; });
  pending.context.document.createElement = tag => {
    if (tag === 'video') return { play: () => new Promise(resolve => { releasePlay = resolve; signalPlay(); }), pause() {} };
    if (tag === 'canvas') return { getContext: () => ({}), captureStream: () => output };
    return createElement(tag);
  };
  const starting = vm.runInContext("toggleLocalMedia('video')", pending.context);
  await playing;
  pending.listeners.pagehide();
  assert(pendingTrack.stopped, 'leaving while camera processing starts stops the pending camera');
  releasePlay();
  await starting;
  assert.equal(vm.runInContext("localMedia.has('video')", pending.context), false);
  live.listeners.pagehide();
  fallback.listeners.pagehide();

  assert.match(source, /send: content\.querySelector\('\.chat-form button\[type="submit"\]'\)/);
  assert.doesNotMatch(source, /Listening in the public room\. Your microphone and camera are off/);
  const pageExit = loadChat();
  pageExit.context.window.startChatMedia();
  const exitRoom = pageExit.rooms.get('public-room');
  exitRoom.addStream = () => Promise.resolve();
  const control = () => ({ dataset: {}, setAttribute() {} });
  const controls = {
    status: control(), join: control(), leave: control(), mic: control(), camera: control(),
    playback: control(), mute: control(), participants: control(), preview: control(),
    videos: { replaceChildren() {}, appendChild() {} }
  };
  pageExit.context.testControls = controls;
  vm.runInContext('mediaUi = testControls', pageExit.context);
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(controls.join.disabled, true);
  assert.equal(controls.mic.disabled, false);
  vm.runInContext("localMedia.set('audio', { getTracks: () => [] })", pageExit.context);
  exitRoom.handlers.join('new-peer');
  await new Promise(resolve => setTimeout(resolve, 1250));
  assert.equal(controls.status.textContent, 'Connected to the public room.', 'admission rechecks do not misreport active devices');
  vm.runInContext("localMedia.delete('audio')", pageExit.context);
  pageExit.listeners.pagehide();
  assert.equal(controls.join.disabled, false, 'pagehide immediately offers rejoin');
  assert.equal(controls.mic.disabled, true, 'pagehide immediately disables device controls');
  await Promise.resolve();
  assert.equal(exitRoom.leaveCount, 1, 'page exit leaves the media room');
  assert.equal(pageExit.captureRequests, 0);
  assert.equal(vm.runInContext('mediaAdmitted', pageExit.context), false);
  console.log('Shared media room API, listener, six-person cap, simultaneous admission, cleanup, and disclosure checks passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
