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

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const peerName = id => (peers.get(id) || {}).name || 'someone';

const style = document.createElement('style');
style.textContent = `
  .chat-body{display:flex;flex:1;min-height:0;background:#c0c0c0;font:12px Tahoma,Arial,sans-serif;color:#000}
  .chat-side{width:170px;display:flex;flex-direction:column;border-right:2px solid #808080;padding:4px;gap:4px}
  .chat-me{padding:2px 4px}
  .chat-users{flex:1;overflow:auto;background:#fff;border:2px inset #808080}
  .chat-user{padding:3px 5px;cursor:pointer;display:flex;justify-content:space-between}
  .chat-user.sel{background:var(--acc-dark);color:#fff}
  .chat-badge{background:#c00;color:#fff;border-radius:8px;padding:0 5px;font-size:10px}
  .chat-main{flex:1;display:flex;flex-direction:column;padding:4px;gap:4px;min-width:0}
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
  @keyframes chat-pop{0%{transform:scale(0)}70%{transform:scale(1.4)}100%{transform:scale(1)}}
  .chat-empty{color:#555;padding:6px}
  .chat-toast{position:fixed;right:12px;bottom:46px;z-index:2147483000;width:240px;background:#c0c0c0;
    border:2px outset #fff;box-shadow:2px 2px 0 #000;font:12px Tahoma,Arial,sans-serif;color:#000;cursor:pointer}
  .chat-toast .t{background:linear-gradient(90deg,var(--acc-dark),var(--acc-light));color:#fff;padding:2px 5px;font-weight:bold}
  .chat-toast .b{padding:6px;word-wrap:break-word}
  @media (max-width:600px){.chat-side{width:110px}}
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
  if (d.dataset.state === state) return;
  d.dataset.state = state;
  d.title = { unread: 'New message', online: 'Someone is online', alone: 'Nobody else online' }[state];
}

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
  win.className = 'win98-window bevel-out';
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
    send: content.querySelector('button'),
    count: titlebar.querySelector('#chat-count')
  };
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

  openWindows[id] = { el: win, minimized: false, titlebarEl: titlebar, cleanup: () => { ui = null; } };
  addTaskbarEntry(id, 'chat', CHAT_ICON);
  bringToFront(id);
  renderUsers();
  renderLog();
  updateTaskbarBadge();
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
