// Anonymous presence + direct messages between visitors who are online at the same time.
// Serverless: peers find each other through Trystero (WebRTC, signalled over public Nostr relays).
import { joinRoom, selfId } from 'https://esm.sh/trystero@0.21.5/nostr';

const ADJ = ['Sleepy', 'Neon', 'Fuzzy', 'Velvet', 'Cosmic', 'Dusty', 'Lucky', 'Quiet', 'Pixel', 'Mellow', 'Crimson', 'Turbo'];
const NOUN = ['Otter', 'Comet', 'Moth', 'Walrus', 'Pigeon', 'Cactus', 'Ghost', 'Falcon', 'Noodle', 'Badger', 'Lantern', 'Gecko'];
const pick = a => a[Math.floor(Math.random() * a.length)];

let myName = null;
try { myName = sessionStorage.getItem('chat-name'); } catch (e) {}
if (!myName) {
  myName = pick(ADJ) + pick(NOUN) + (10 + Math.floor(Math.random() * 90));
  try { sessionStorage.setItem('chat-name', myName); } catch (e) {}
}

const CHAT_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 2.5h13v8h-7l-3 3v-3h-3z" fill="#fff" stroke="#000"/><rect x="4" y="5" width="8" height="1.2" fill="#000080"/><rect x="4" y="7.5" width="5" height="1.2" fill="#000080"/></svg>';
const peers = new Map();   // peerId -> { name, unread, messages: [{mine, text, t}] }
let activePeer = null;
let ui = null;
let sendHello, sendMsg;
let mediaRoom = null;
let mediaSendRoster = null;
let mediaUi = null;
let mediaLoggedIn = false;
let mediaAdmitted = false;
let mediaJoinedAt = 0;
let mediaEpoch = 0;
let mediaAdmissionTimer = null;
let mediaLeavePending = false;
let mediaRejoinAfterLeave = false;
let mediaExplicitlyLeft = false;
let remotePlaybackEnabled = false;
let remotePlaybackMuted = false;
const mediaRoster = new Map();
const localMedia = new Map();
const remoteMedia = new Map();

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const peerName = id => (peers.get(id) || {}).name || 'someone';
const mediaPeerName = id => (mediaRoster.get(id) || {}).name || 'Visitor ' + id.slice(0, 6);

const style = document.createElement('style');
style.textContent = `
  .chat-window{resize:both;overflow:hidden;min-width:320px;min-height:280px}
  .chat-body{display:flex;flex:1;min-height:0;background:#c0c0c0;font:12px Tahoma,Arial,sans-serif;color:#000}
  .chat-side{width:170px;display:flex;flex-direction:column;border-right:2px solid #808080;padding:4px;gap:4px}
  .chat-me{padding:2px 4px}
  .chat-users{flex:1;overflow:auto;background:#fff;border:2px inset #808080}
  .chat-user{padding:3px 5px;cursor:pointer;display:flex;justify-content:space-between}
  .chat-user.sel{background:var(--acc-dark);color:#fff}
  .chat-badge{background:#c00;color:#fff;border-radius:8px;padding:0 5px;font-size:10px}
  .chat-main{flex:1;display:flex;flex-direction:column;padding:4px;gap:4px;min-width:0;min-height:0;container-type:size}
  .chat-log{flex:1;overflow:auto;background:#fff;border:2px inset #808080;padding:4px}
  .chat-line{margin:2px 0;word-wrap:break-word}.chat-line.me b{color:var(--acc-dark)}.chat-line.them b{color:#800000}
  .chat-form{display:flex;gap:4px}.chat-form input{flex:1;min-width:0}
  .chat-btn{font:inherit;padding:3px 14px;color:#fff;cursor:pointer;border:0;
    background:linear-gradient(180deg,var(--acc-mid),var(--acc-dark));
    box-shadow:inset 1px 1px 0 var(--acc-light),inset -1px -1px 0 #0a0a0a,inset 2px 2px 0 rgba(255,255,255,.25),inset -2px -2px 0 rgba(0,0,0,.35)}
  .chat-btn:active{box-shadow:inset 1px 1px 0 #0a0a0a,inset -1px -1px 0 var(--acc-light);padding:4px 13px 2px 15px}
  .chat-btn:disabled{background:#a0a0a0;color:#666;cursor:default;box-shadow:inset 1px 1px 0 #fff,inset -1px -1px 0 #808080}
  .chat-form input{border:2px inset #808080;font:inherit;padding:3px}
  .taskbar-item[data-id="chat"]{position:relative}
  .chat-status-dot{position:absolute;left:14px;top:2px;width:8px;height:8px;border-radius:50%;box-sizing:border-box;
    border:1px solid #000;pointer-events:none}
  .chat-status-dot[data-state="alone"]{background:#ffd500}
  .chat-status-dot[data-state="online"]{background:#1fd12f}
  .chat-status-dot[data-state="unread"]{background:#e00;animation:chat-pop .4s ease-out}
  .chat-status-dot[data-media="listening"]{outline:2px solid #00a}
  @keyframes chat-pop{0%{transform:scale(0)}70%{transform:scale(1.4)}100%{transform:scale(1)}}
  .chat-empty{color:#555;padding:6px}
  .chat-toast{position:fixed;right:12px;bottom:46px;z-index:2147483000;width:240px;background:#c0c0c0;
    border:2px outset #fff;box-shadow:2px 2px 0 #000;font:12px Tahoma,Arial,sans-serif;color:#000;cursor:pointer}
  .chat-toast .t{background:linear-gradient(90deg,var(--acc-dark),var(--acc-light));color:#fff;padding:2px 5px;font-weight:bold}
  .chat-toast .b{padding:6px;word-wrap:break-word}
  .chat-media{flex:0 0 auto;max-height:48%;overflow:auto;border:2px inset #808080;background:#d4d0c8;padding:6px}
  .chat-media-title{font-weight:bold;margin-bottom:4px}
  .chat-media-disclosure{margin:4px 0;line-height:1.35}
  .chat-media-status{min-height:16px;margin:3px 0}
  .chat-media-controls{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0}
  .chat-media-controls .chat-btn{padding:4px 8px}
  .chat-media-participants{margin:4px 0;line-height:1.4;overflow-wrap:anywhere}
  .chat-media-videos{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:5px}
  .chat-media-tile{min-width:0;background:#000;color:#fff;text-align:center}
  .chat-media-tile video{display:block;width:auto;height:auto;max-width:100%;max-height:35cqh;margin:0 auto;background:#000}
  .chat-media-tile span{display:block;padding:3px;overflow:hidden;text-overflow:ellipsis}
  .chat-media-preview{width:auto;height:auto;max-width:100%;max-height:35cqh;background:#222}
  .chat-media[hidden],.chat-media-videos:empty{display:none}
  @media(max-width:600px){
    .chat-body{flex-direction:column}
    .chat-side{width:auto;max-height:86px;min-height:70px;border-right:0;border-bottom:2px solid #808080}
    .chat-users{min-height:36px}
    .chat-media{max-height:44%}
    .chat-media-controls .chat-btn{flex:1 1 42%;min-height:40px;white-space:normal}
    .chat-media-videos{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
  }
`;
document.head.appendChild(style);

function totalUnread() { let n = 0; peers.forEach(p => n += p.unread); return n; }

function renderUsers() {
  if (!ui) return;
  ui.me.textContent = 'You are ' + myName;
  ui.users.innerHTML = '';
  if (!peers.size) {
    ui.users.innerHTML = '<div class="chat-empty">Nobody else is online right now.</div>';
  }
  peers.forEach((p, id) => {
    const d = document.createElement('div');
    d.className = 'chat-user' + (id === activePeer ? ' sel' : '');
    d.innerHTML = '<span>' + esc(p.name) + '</span>' + (p.unread ? '<span class="chat-badge">' + p.unread + '</span>' : '');
    d.addEventListener('click', () => selectPeer(id));
    ui.users.appendChild(d);
  });
  ui.count.textContent = (peers.size + 1) + ' online';
}

function renderLog() {
  if (!ui) return;
  const p = peers.get(activePeer);
  ui.log.innerHTML = '';
  ui.input.disabled = ui.send.disabled = !p;
  if (!p) {
    ui.log.innerHTML = '<div class="chat-empty">' + (activePeer ? 'That person left.' : 'Pick someone from the list to message them.') + '</div>';
    return;
  }
  p.messages.forEach(m => {
    const l = document.createElement('div');
    l.className = 'chat-line ' + (m.mine ? 'me' : 'them');
    l.innerHTML = '<b>' + esc(m.mine ? myName : p.name) + ':</b> ' + esc(m.text);
    ui.log.appendChild(l);
  });
  ui.log.scrollTop = ui.log.scrollHeight;
}

function selectPeer(id) {
  activePeer = id;
  const p = peers.get(id);
  if (p) p.unread = 0;
  renderUsers();
  renderLog();
  updateTaskbarBadge();
  if (ui && ui.input) ui.input.focus();
}

function toast(id, text) {
  const t = document.createElement('div');
  t.className = 'chat-toast';
  t.innerHTML = '<div class="t">New message from ' + esc(peerName(id)) + '</div><div class="b">' + esc(text.slice(0, 120)) + '</div>';
  t.addEventListener('click', () => { t.remove(); openChatWindow(); selectPeer(id); });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 7000);
}

// Status dot on the taskbar icon: red = unread, green = someone online, yellow = alone.
function updateTaskbarBadge() {
  const item = document.querySelector('.taskbar-item[data-id="chat"]');
  if (!item) return;
  let d = item.querySelector('.chat-status-dot');
  if (!d) {
    d = document.createElement('span');
    d.className = 'chat-status-dot';
    item.appendChild(d);
  }
  const state = totalUnread() ? 'unread' : peers.size ? 'online' : 'alone';
  d.dataset.media = mediaRoom && mediaAdmitted ? 'listening' : '';
  d.dataset.state = state;
  d.title = ( { unread: 'New message', online: 'Someone is online', alone: 'Nobody else online' }[state] )
    + (mediaRoom && mediaAdmitted ? '; listening in the shared media room' : '');
}

function setMediaStatus(text, isError = false) {
  if (mediaUi && mediaUi.status) {
    mediaUi.status.textContent = text;
    mediaUi.status.setAttribute('role', isError ? 'alert' : 'status');
  }
  updateTaskbarBadge();
}

function renderMediaRoom() {
  if (!mediaUi) return;
  const connected = mediaRoom && mediaAdmitted;
  mediaUi.join.disabled = !mediaLoggedIn || !!mediaRoom;
  mediaUi.leave.disabled = !mediaRoom;
  mediaUi.mic.disabled = !connected || !!mediaUi.mic.dataset.pending;
  mediaUi.camera.disabled = !connected || !!mediaUi.camera.dataset.pending;
  mediaUi.mic.textContent = localMedia.has('audio') ? 'Turn microphone off' : 'Turn microphone on';
  mediaUi.camera.textContent = localMedia.has('video') ? 'Turn camera off' : 'Turn camera on';
  mediaUi.mic.setAttribute('aria-pressed', String(localMedia.has('audio')));
  mediaUi.camera.setAttribute('aria-pressed', String(localMedia.has('video')));
  mediaUi.playback.hidden = remotePlaybackEnabled;
  mediaUi.mute.disabled = ![...remoteMedia.values()].some(peer => peer.audio);
  mediaUi.mute.textContent = remotePlaybackMuted ? 'Unmute remote audio' : 'Mute remote audio';
  mediaUi.participants.textContent = mediaRoom
    ? 'In room: ' + [myName, ...[...mediaRoster.entries()].filter(([id]) => id !== selfId).map(([, p]) => p.name)].filter(Boolean).join(', ')
    : 'Not in the media room.';
  mediaUi.videos.replaceChildren();
  remoteMedia.forEach((peer, id) => {
    if (!peer.video || !peer.video.srcObject) return;
    const tile = document.createElement('div');
    tile.className = 'chat-media-tile';
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    video.muted = true;
    video.srcObject = peer.video.srcObject;
    const name = document.createElement('span');
    name.textContent = peer.name || mediaPeerName(id);
    tile.append(video, name);
    mediaUi.videos.appendChild(tile);
    video.play().catch(() => {});
  });
  const preview = localMedia.get('video');
  mediaUi.preview.hidden = !preview;
  mediaUi.preview.srcObject = preview || null;
  if (preview) mediaUi.preview.play().catch(() => {});
}

function sendMediaRoster(target) {
  if (!mediaRoom || !mediaSendRoster) return;
  mediaSendRoster({
    name: myName,
    joinedAt: mediaJoinedAt,
    audio: localMedia.has('audio'),
    video: localMedia.has('video')
  }, target);
}

function clearRemoteMedia(id) {
  const peer = remoteMedia.get(id);
  if (!peer) return;
  if (peer.audio) {
    peer.audio.pause();
    peer.audio.srcObject = null;
    peer.audio.remove();
  }
  if (peer.video) peer.video.srcObject = null;
  remoteMedia.delete(id);
  mediaRoster.delete(id);
  renderMediaRoom();
}

function renderRemoteMedia(peer, id) {
  const uniqueLiveTracks = tracks => [...new Map(tracks
    .filter(track => track.readyState !== 'ended')
    .map(track => [track.id, track])).values()];
  const audioTracks = uniqueLiveTracks([...peer.streams.values()].flatMap(item => item.getAudioTracks()));
  const videoTracks = uniqueLiveTracks([...peer.streams.values()].flatMap(item => item.getVideoTracks()));
  if (peer.audio) {
    peer.audio.pause();
    peer.audio.srcObject = null;
    peer.audio.remove();
    peer.audio = null;
  }
  if (peer.video) {
    peer.video.srcObject = null;
    peer.video = null;
  }
  if (audioTracks.length) {
    peer.audio = document.createElement('audio');
    peer.audio.autoplay = true;
    peer.audio.srcObject = new MediaStream(audioTracks);
    peer.audio.muted = remotePlaybackMuted;
    peer.audio.volume = window.getSystemVolume ? window.getSystemVolume() : 1;
    document.body.appendChild(peer.audio);
    if (remotePlaybackEnabled) peer.audio.play().catch(() => {
      remotePlaybackEnabled = false;
      setMediaStatus('Audio playback is blocked. Select Enable audio playback.', true);
      renderMediaRoom();
    });
    else peer.audio.play().catch(() => {
      if (mediaUi) mediaUi.playback.hidden = false;
      setMediaStatus('Audio playback is blocked. Select Enable audio playback.', true);
    });
  }
  if (videoTracks.length) {
    peer.video = document.createElement('video');
    peer.video.autoplay = true;
    peer.video.playsInline = true;
    peer.video.muted = true;
    peer.video.srcObject = new MediaStream(videoTracks);
  }
  remoteMedia.set(id, peer);
  renderMediaRoom();
}

function updateRemoteStream(stream, id, metadata) {
  if (!mediaRoom) return;
  const kind = metadata && metadata.kind;
  const peer = remoteMedia.get(id) || { name: mediaPeerName(id), streams: new Map() };
  if (kind === 'audio' || kind === 'video') peer.streams.set(kind, stream);
  else {
    if (stream.getAudioTracks().length) peer.streams.set('audio', stream);
    if (stream.getVideoTracks().length) peer.streams.set('video', stream);
  }
  if (mediaAdmitted) renderRemoteMedia(peer, id);
  else remoteMedia.set(id, peer);
}

function stopLocalMedia() {
  localMedia.forEach((stream, kind) => {
    if (mediaRoom) {
      try { mediaRoom.removeStream(stream); } catch (e) { console.warn('could not remove shared media', e); }
    }
    stream.getTracks().forEach(track => {
      track.onended = null;
      track.stop();
    });
    localMedia.delete(kind);
  });
}

async function leaveMediaRoom(status = 'You left the media room.') {
  mediaEpoch++;
  clearTimeout(mediaAdmissionTimer);
  mediaAdmissionTimer = null;
  const room = mediaRoom;
  mediaRoom = null;
  mediaSendRoster = null;
  mediaAdmitted = false;
  mediaLeavePending = !!room;
  stopLocalMedia();
  [...remoteMedia.keys()].forEach(clearRemoteMedia);
  mediaRoster.clear();
  setMediaStatus(status);
  renderMediaRoom();
  if (room) {
    try { await room.leave(); } catch (e) { console.warn('could not leave media room cleanly', e); }
  }
  mediaLeavePending = false;
  setMediaStatus(status);
  renderMediaRoom();
  if (mediaRejoinAfterLeave && mediaLoggedIn && !mediaExplicitlyLeft && openWindows.chat) {
    mediaRejoinAfterLeave = false;
    joinMediaRoom();
  }
}

function scheduleMediaAdmissionCheck(epoch) {
  clearTimeout(mediaAdmissionTimer);
  mediaAdmissionTimer = setTimeout(() => {
    if (!mediaRoom || epoch !== mediaEpoch) return;
    const ids = [selfId, ...Object.keys(mediaRoom.getPeers())];
    if (ids.length <= 6) {
      const newlyAdmitted = !mediaAdmitted;
      mediaAdmitted = true;
      setMediaStatus('Connected to the public room.');
      if (newlyAdmitted) remoteMedia.forEach((peer, id) => renderRemoteMedia(peer, id));
      mediaRoster.forEach((_, id) => sendMediaRoster(id));
      renderMediaRoom();
      sendMediaRoster();
      return;
    }
    const byJoinTime = ids.map(id => {
      const details = id === selfId ? { joinedAt: mediaJoinedAt } : mediaRoster.get(id);
      return { id, joinedAt: details && Number.isFinite(details.joinedAt) ? details.joinedAt : Infinity };
    }).sort((a, b) => a.joinedAt - b.joinedAt || a.id.localeCompare(b.id));
    if (byJoinTime.slice(0, 6).some(peer => peer.id === selfId)) {
      const newlyAdmitted = !mediaAdmitted;
      mediaAdmitted = true;
      setMediaStatus('Connected to the public room.');
      if (newlyAdmitted) remoteMedia.forEach((peer, id) => renderRemoteMedia(peer, id));
      renderMediaRoom();
      sendMediaRoster();
    } else {
      mediaExplicitlyLeft = true;
      leaveMediaRoom('The room is full (six participants maximum). Select Rejoin to try again.');
    }
  }, 1200);
}

function joinMediaRoom() {
  if (!mediaLoggedIn || mediaRoom || mediaExplicitlyLeft) return;
  if (mediaLeavePending) {
    mediaRejoinAfterLeave = true;
    return;
  }
  const epoch = ++mediaEpoch;
  mediaJoinedAt = Date.now();
  let room;
  try {
    room = joinRoom({ appId: 'vincentlaguardia-website-chat-media' }, 'public-room');
    mediaRoom = room;
    mediaAdmitted = false;
    const [sendRoster, onRoster] = room.makeAction('roster');
    mediaSendRoster = sendRoster;
    onRoster((value, id) => {
      if (!mediaRoom || epoch !== mediaEpoch || !value || typeof value.name !== 'string') return;
      const previous = mediaRoster.get(id) || {};
      mediaRoster.set(id, {
        name: value.name.slice(0, 32),
        joinedAt: Number.isFinite(value.joinedAt) ? value.joinedAt : previous.joinedAt,
        audio: !!value.audio,
        video: !!value.video
      });
      const remote = remoteMedia.get(id);
      if (remote) {
        remote.name = mediaRoster.get(id).name;
        let streamChanged = false;
        if (!value.audio && remote.streams.has('audio')) streamChanged = remote.streams.delete('audio') || streamChanged;
        if (!value.video && remote.streams.has('video')) streamChanged = remote.streams.delete('video') || streamChanged;
        if (streamChanged && mediaAdmitted) renderRemoteMedia(remote, id);
      }
      renderMediaRoom();
      if (!mediaAdmitted) scheduleMediaAdmissionCheck(epoch);
    });
    room.onPeerJoin(id => {
      if (mediaRoom !== room || epoch !== mediaEpoch) return;
      sendMediaRoster(id);
      if (mediaAdmitted) {
        localMedia.forEach((stream, kind) => room.addStream(stream, id, { kind }));
      }
      scheduleMediaAdmissionCheck(epoch);
    });
    room.onPeerLeave(id => {
      if (mediaRoom !== room || epoch !== mediaEpoch) return;
      clearRemoteMedia(id);
      mediaRoster.delete(id);
      scheduleMediaAdmissionCheck(epoch);
    });
    room.onPeerStream((stream, id, metadata) => {
      if (mediaRoom === room && epoch === mediaEpoch) updateRemoteStream(stream, id, metadata);
    });
    setMediaStatus('Checking room availability…');
    renderMediaRoom();
    sendMediaRoster();
    scheduleMediaAdmissionCheck(epoch);
  } catch (e) {
    mediaRoom = null;
    mediaAdmitted = false;
    if (room) room.leave().catch(error => console.warn('could not leave failed media room', error));
    setMediaStatus('Could not join the media room: ' + (e && e.message || 'connection error'), true);
    renderMediaRoom();
  }
}

function mediaErrorMessage(error) {
  if (error && (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError')) return 'Permission was denied. Allow access in your browser and try again.';
  if (error && (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError')) return 'No compatible microphone or camera was found.';
  if (error && error.name === 'NotReadableError') return 'The device is unavailable or is being used by another app.';
  return 'Could not start the device: ' + (error && error.message || 'unknown error');
}

async function toggleLocalMedia(kind) {
  if (!mediaRoom || !mediaAdmitted) return;
  if (localMedia.has(kind)) {
    const stream = localMedia.get(kind);
    localMedia.delete(kind);
    if (mediaRoom) {
      try { mediaRoom.removeStream(stream); } catch (e) { console.warn('could not remove shared media', e); }
    }
    stream.getTracks().forEach(track => {
      track.onended = null;
      track.stop();
    });
    sendMediaRoster();
    renderMediaRoom();
    setMediaStatus(kind === 'audio' ? 'Microphone is off.' : 'Camera is off.');
    return;
  }
  const epoch = mediaEpoch;
  const room = mediaRoom;
  let stream;
  const button = kind === 'audio' ? mediaUi && mediaUi.mic : mediaUi && mediaUi.camera;
  if (button) {
    button.dataset.pending = 'true';
    button.disabled = true;
  }
  renderMediaRoom();
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser does not support camera or microphone capture.');
    const constraints = kind === 'audio'
      ? { audio: true, video: false }
      : { audio: false, video: { width: { ideal: 480, max: 640 }, height: { ideal: 360, max: 480 }, frameRate: { ideal: 20, max: 24 } } };
    stream = await navigator.mediaDevices.getUserMedia(constraints);
    if (!mediaRoom || !mediaAdmitted || epoch !== mediaEpoch) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const track = stream.getTracks()[0];
    if (!track) throw new Error('The selected device did not provide a media track.');
    if (track.readyState === 'ended') throw new Error('The selected device stopped before it could be shared.');
    track.onended = () => {
      if (localMedia.get(kind) !== stream) return;
      localMedia.delete(kind);
      if (mediaRoom) {
        try { mediaRoom.removeStream(stream); } catch (e) { console.warn('could not remove ended media', e); }
      }
      sendMediaRoster();
      renderMediaRoom();
      setMediaStatus(kind === 'audio' ? 'Your microphone disconnected.' : 'Your camera disconnected.', true);
    };
    localMedia.set(kind, stream);
    await room.addStream(stream, null, { kind });
    if (epoch !== mediaEpoch || localMedia.get(kind) !== stream) return;
    sendMediaRoster();
    setMediaStatus(kind === 'audio' ? 'Microphone is on and being shared.' : 'Camera is on and being shared.');
  } catch (e) {
    if (stream) {
      if (localMedia.get(kind) === stream) localMedia.delete(kind);
      try { room.removeStream(stream); } catch (error) { console.warn('could not remove failed shared media', error); }
      stream.getTracks().forEach(track => {
        track.onended = null;
        track.stop();
      });
      if (epoch === mediaEpoch) sendMediaRoster();
    }
    if (epoch === mediaEpoch) setMediaStatus(mediaErrorMessage(e), true);
  } finally {
    if (button) {
      delete button.dataset.pending;
      button.disabled = !mediaRoom || !mediaAdmitted;
    }
    renderMediaRoom();
  }
}

function enableRemotePlayback() {
  remotePlaybackEnabled = true;
  const attempts = [];
  remoteMedia.forEach(peer => {
    if (peer.audio) {
      peer.audio.muted = remotePlaybackMuted;
      attempts.push(peer.audio.play());
    }
  });
  Promise.all(attempts).then(() => setMediaStatus('Remote audio playback enabled.')).catch(() => {
    remotePlaybackEnabled = false;
    setMediaStatus('Audio playback is still blocked. Check browser playback settings and retry.', true);
    renderMediaRoom();
  });
  renderMediaRoom();
}

function setRemotePlaybackMuted(muted) {
  remotePlaybackMuted = muted;
  remoteMedia.forEach(peer => { if (peer.audio) peer.audio.muted = muted; });
  renderMediaRoom();
}

window.startChatMedia = () => {
  mediaLoggedIn = true;
  mediaExplicitlyLeft = false;
  joinMediaRoom();
};
if (window.chatMediaLoginSucceeded) window.startChatMedia();

function onMessage(text, id) {
  if (typeof text !== 'string' || !text.trim()) return;
  text = text.slice(0, 500);
  const p = peers.get(id);
  if (!p) return;
  p.messages.push({ mine: false, text });
  const viewing = ui && id === activePeer && openWindows.chat && !openWindows.chat.minimized;
  if (viewing) renderLog();
  else { p.unread++; toast(id, text); renderUsers(); updateTaskbarBadge(); }
}

function sendTo(id, text) {
  text = text.trim().slice(0, 500);
  const p = peers.get(id);
  if (!text || !p) return;
  sendMsg(text, id);
  p.messages.push({ mine: true, text });
  renderLog();
}

function openChatWindow() {
  const id = 'chat';
  if (openWindows[id]) {
    if (openWindows[id].minimized) toggleMinimize(id); else bringToFront(id);
    return;
  }
  const win = document.createElement('div');
  win.className = 'win98-window bevel-out chat-window';
  cascade = (cascade + 1) % 8;
  const w = Math.min(520, window.innerWidth - 20), h = Math.min(380, window.innerHeight - 60);
  win.style.left = (Math.max(0, Math.round((window.innerWidth - w) / 2)) + cascade * 20) + 'px';
  win.style.top = (Math.max(0, Math.round((window.innerHeight - h) / 2)) + cascade * 18) + 'px';
  win.style.width = w + 'px';
  win.style.height = h + 'px';

  const titlebar = document.createElement('div');
  titlebar.className = 'win98-titlebar';
  titlebar.innerHTML = `
    <span class="title-text">chat <span id="chat-count"></span></span>
    <div class="win-buttons">
      <div class="win-btn" data-action="min">_</div>
      <div class="win-btn" data-action="max" role="button" tabindex="0" aria-label="Maximize"><span aria-hidden="true">&#9633;</span></div>
      <div class="win-btn" data-action="close">&times;</div>
    </div>`;

  const content = document.createElement('div');
  content.className = 'win98-content';
  content.style.cssText = 'padding:0;flex:1;display:flex;flex-direction:column;overflow:hidden;';
  content.innerHTML = `
    <div class="chat-body">
      <div class="chat-side"><div class="chat-me"></div><div class="chat-users"></div></div>
      <div class="chat-main">
        <section class="chat-media" aria-label="Shared media room">
          <div class="chat-media-title">Public voice &amp; video room</div>
          <div class="chat-media-disclosure">Public room: other participants may hear, see, and record broadcasts.</div>
          <details class="chat-media-disclosure">
            <summary>Privacy, device, and connection limits</summary>
            <div>Device access requires your permission and HTTPS. Peer connections can expose network metadata; connectivity, privacy, moderation, and availability are not guaranteed.</div>
          </details>
          <div class="chat-media-status" role="status" aria-live="polite">Not in the media room.</div>
          <div class="chat-media-controls">
            <button class="chat-btn media-join" type="button">Rejoin room</button>
            <button class="chat-btn media-leave" type="button">Leave room</button>
            <button class="chat-btn media-mic" type="button" aria-pressed="false">Turn microphone on</button>
            <button class="chat-btn media-camera" type="button" aria-pressed="false">Turn camera on</button>
            <button class="chat-btn media-playback" type="button" hidden>Enable audio playback</button>
            <button class="chat-btn media-mute" type="button" disabled>Mute remote audio</button>
          </div>
          <div class="chat-media-participants"></div>
          <video class="chat-media-preview" autoplay playsinline muted hidden aria-label="Your camera preview"></video>
          <div class="chat-media-videos" aria-label="Other participants' video"></div>
        </section>
        <div class="chat-log"></div>
        <form class="chat-form"><input type="text" maxlength="500" placeholder="Type a message..." autocomplete="off"><button class="chat-btn" type="submit">Send</button></form>
      </div>
    </div>`;
  win.appendChild(titlebar);
  win.appendChild(content);
  document.getElementById('desktop').appendChild(win);

  ui = {
    me: content.querySelector('.chat-me'),
    users: content.querySelector('.chat-users'),
    log: content.querySelector('.chat-log'),
    input: content.querySelector('input'),
    send: content.querySelector('.chat-form button[type="submit"]'),
    count: titlebar.querySelector('#chat-count'),
    media: content.querySelector('.chat-media'),
    status: content.querySelector('.chat-media-status'),
    join: content.querySelector('.media-join'),
    leave: content.querySelector('.media-leave'),
    mic: content.querySelector('.media-mic'),
    camera: content.querySelector('.media-camera'),
    playback: content.querySelector('.media-playback'),
    mute: content.querySelector('.media-mute'),
    participants: content.querySelector('.chat-media-participants'),
    preview: content.querySelector('.chat-media-preview'),
    videos: content.querySelector('.chat-media-videos')
  };
  mediaUi = ui;
  mediaUi.join.addEventListener('click', () => {
    mediaExplicitlyLeft = false;
    joinMediaRoom();
  });
  mediaUi.leave.addEventListener('click', () => {
    mediaExplicitlyLeft = true;
    leaveMediaRoom('You left the media room. Select Rejoin room when you are ready.');
  });
  mediaUi.mic.addEventListener('click', () => toggleLocalMedia('audio'));
  mediaUi.camera.addEventListener('click', () => toggleLocalMedia('video'));
  mediaUi.playback.addEventListener('click', enableRemotePlayback);
  mediaUi.mute.addEventListener('click', () => setRemotePlaybackMuted(!remotePlaybackMuted));
  content.querySelector('form').addEventListener('submit', e => {
    e.preventDefault();
    if (!activePeer) return;
    sendTo(activePeer, ui.input.value);
    ui.input.value = '';
  });

  win.addEventListener('mousedown', () => bringToFront(id));
  titlebar.querySelector('[data-action="close"]').addEventListener('click', () => closeWindow(id));
  titlebar.querySelector('[data-action="min"]').addEventListener('click', () => toggleMinimize(id));
  attachMaximizeHandlers(titlebar, id);
  makeDraggable(win, titlebar);

  openWindows[id] = {
    el: win,
    minimized: false,
    titlebarEl: titlebar,
    cleanup: () => {
      ui = null;
      mediaUi = null;
      mediaExplicitlyLeft = false;
      leaveMediaRoom('Chat closed. The media room is disconnected and local devices are off.');
    }
  };
  addTaskbarEntry(id, 'chat', CHAT_ICON);
  bringToFront(id);
  renderUsers();
  renderLog();
  renderMediaRoom();
  updateTaskbarBadge();
  if (mediaLoggedIn) {
    mediaExplicitlyLeft = false;
    joinMediaRoom();
  }
}
window.openChatWindow = openChatWindow;

try {
  const room = joinRoom({ appId: 'vincentlaguardia-website-chat' }, 'lobby');
  const [sendH, onHello] = room.makeAction('hello');
  const [sendM, onMsg] = room.makeAction('msg');
  sendHello = sendH;
  sendMsg = sendM;

  onHello((name, id) => {
    if (typeof name !== 'string') return;
    const p = peers.get(id) || { unread: 0, messages: [] };
    p.name = name.slice(0, 32);
    peers.set(id, p);
    renderUsers();
    updateTaskbarBadge();
  });
  onMsg(onMessage);
  room.onPeerJoin(id => sendHello(myName, id));
  room.onPeerLeave(id => {
    peers.delete(id);
    renderUsers();
    updateTaskbarBadge();
    if (id === activePeer) renderLog();
  });
} catch (e) {
  console.warn('chat unavailable', e);
}

window.addEventListener('pagehide', () => {
  mediaExplicitlyLeft = true;
  mediaRejoinAfterLeave = false;
  leaveMediaRoom('You left the media room. Select Rejoin room when you are ready.');
});
