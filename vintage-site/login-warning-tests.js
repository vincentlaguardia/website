const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const start = html.indexOf('/* ---------- login ---------- */');
const end = html.indexOf('/* ---------- system volume ---------- */', start);
assert(start >= 0 && end > start);
assert(html.includes('if you guess wrong again ur ip address will be banned 4 eternity'));
const code = html.slice(start, end);

function setup(store = new Map(), cookies = new Map(), blockedStorage = false) {
  const elements = {};
  let mediaStarts = 0;
  function element(id) {
    const listeners = {};
    return {
      id, listeners, style: {}, value: '', open: false, textContent: '',
      addEventListener(type, fn) { listeners[type] = fn; },
      focus() { this.focused = true; },
      showModal() { this.open = true; },
      close() { this.open = false; if (listeners.close) listeners.close(); },
      set selectedIndex(index) { if (index === 0) this.value = ''; }
    };
  }
  for (const id of ['password-input', 'login-error', 'login-warning', 'login-warning-ok',
    'login-ok', 'login-hint', 'login-hint-text', 'login-screen', 'desktop']) elements[id] = element(id);
  const document = {
    getElementById: id => elements[id] || null,
    createElement: () => element(''),
    body: { appendChild(el) { elements[el.id] = el; } },
    get cookie() { return [...cookies].map(([key, value]) => key + '=' + value).join('; '); },
    set cookie(value) {
      const [pair, ...attributes] = value.split(';');
      const separator = pair.indexOf('='), key = pair.slice(0, separator), val = pair.slice(separator + 1);
      if (attributes.some(attribute => attribute.trim() === 'max-age=0')) cookies.delete(key);
      else cookies.set(key, val);
    }
  };
  const localStorage = {
    getItem(key) { if (blockedStorage) throw new Error('blocked'); return store.get(key) || null; },
    setItem(key, value) { if (blockedStorage) throw new Error('blocked'); store.set(key, value); },
    removeItem(key) { if (blockedStorage) throw new Error('blocked'); store.delete(key); }
  };
  const context = {
    document, localStorage, SITE_PASSWORD: 'test-only-correct-answer',
    loadDesktopRootsFromManifest: async () => {}, buildDesktopIcons() {}, initWallpaper() {},
    updateClock() {}, setInterval() {}, openBrowserWindow() {}, toggleMinimize() {},
    openMediaPlayerWindow() {}, window: {
      startChatMedia() { mediaStarts++; },
      matchMedia: () => ({ matches: false })
    }
  };
  vm.createContext(context);
  vm.runInContext(code, context);
  return { context, elements, store, cookies, get mediaStarts() { return mediaStarts; } };
}

(async () => {
  const first = setup();
  await first.context.tryLogin();
  assert.equal(first.elements['login-warning'].open, false, 'An empty selection does not use a guess');
  assert.equal(first.store.has('site-login-warned'), false);
  first.elements['password-input'].value = 'wrong';
  await first.context.tryLogin();
  assert.equal(first.elements['login-warning'].open, true, 'First wrong guess displays the warning');
  assert.equal(first.store.has('site-banned'), false);
  assert.equal(first.store.get('site-login-warned'), '1');
  assert.equal(first.cookies.get('site-login-warned'), '1');
  first.elements['password-input'].value = 'wrong';
  await first.context.tryLogin();
  assert.equal(first.store.has('site-banned'), false, 'An open warning cannot consume another guess');
  first.elements['login-warning-ok'].listeners.click();
  assert.equal(first.elements['login-warning'].open, false);
  assert.equal(first.elements['password-input'].focused, true);

  const reloaded = setup(first.store, first.cookies);
  reloaded.elements['password-input'].value = 'wrong again';
  await reloaded.context.tryLogin();
  assert.equal(reloaded.store.get('site-banned'), '1', 'A second wrong guess bans even after reload');
  assert(reloaded.elements['ban-overlay'], 'The existing ban popup is shown');
  const banned = setup(reloaded.store, reloaded.cookies);
  assert(banned.elements['ban-overlay'], 'Existing bans remain in force');

  const success = setup();
  success.elements['password-input'].value = 'wrong';
  await success.context.tryLogin();
  success.elements['login-warning-ok'].listeners.click();
  success.elements['password-input'].value = 'test-only-correct-answer';
  await success.context.tryLogin();
  assert.equal(success.elements.desktop.style.display, 'block', 'A correct second guess logs in');
  assert.equal(success.mediaStarts, 1, 'A successful login joins the media room');
  assert.equal(success.context.window.chatMediaLoginSucceeded, true, 'Successful login is available to a late-loading chat module');
  assert.equal(success.store.has('site-login-warned'), false, 'A successful login resets the warning');
  assert.equal(success.cookies.has('site-login-warned'), false);
  const nextSession = setup(success.store, success.cookies);
  nextSession.elements['password-input'].value = 'wrong';
  await nextSession.context.tryLogin();
  assert.equal(nextSession.elements['login-warning'].open, true);
  assert.equal(nextSession.store.has('site-banned'), false);

  const cookieOnly = setup(new Map(), new Map(), true);
  cookieOnly.elements['password-input'].value = 'wrong';
  await cookieOnly.context.tryLogin();
  const cookieReload = setup(cookieOnly.store, cookieOnly.cookies, true);
  cookieReload.elements['password-input'].value = 'wrong again';
  await cookieReload.context.tryLogin();
  assert(cookieReload.elements['ban-overlay'], 'The warning also survives reload through the cookie');
  console.log('Login warning, second-guess ban, reload, and successful login checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
