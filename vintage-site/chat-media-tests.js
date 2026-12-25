const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(__dirname + '/chat.js', 'utf8');
const docs = fs.readFileSync(__dirname + '/SHARED-MEDIA-ROOM.md', 'utf8');

assert.match(source, /trystero@0\.21\.5\/nostr/);
assert.match(source, /vincentlaguardia-website-chat-media/);
assert.match(source, /mediaRoom\.addStream\(stream, null, \{ kind \}\)/);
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

function loadChat(id = 'local-peer', joinedAt = Date.now()) {
  const rooms = new Map();
  const listeners = {};
  let captureRequests = 0;
  const document = {
    head: { appendChild() {} },
    createElement() { return { textContent: '' }; },
    querySelector() { return null; }
  };
  const context = {
    document,
    window: { addEventListener(type, fn) { listeners[type] = fn; } },
    sessionStorage: { getItem() { return null; }, setItem() {} },
    navigator: { mediaDevices: { async getUserMedia() { captureRequests++; throw new Error('unexpected automatic capture'); } } },
    MediaStream: class {},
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
  return { context, rooms, listeners, get captureRequests() { return captureRequests; } };
}

(async () => {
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

  const pageExit = loadChat();
  pageExit.context.window.startChatMedia();
  const exitRoom = pageExit.rooms.get('public-room');
  pageExit.listeners.pagehide();
  await Promise.resolve();
  assert.equal(exitRoom.leaveCount, 1, 'page exit leaves the media room');
  assert.equal(pageExit.captureRequests, 0);
  console.log('Shared media room API, listener, six-person cap, simultaneous admission, cleanup, and disclosure checks passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
