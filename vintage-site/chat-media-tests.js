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
  vm.runInContext(source.replace(/^import .*;\s*$/m, ''), context, { filename: 'chat.js' });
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
