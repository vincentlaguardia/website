const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.match(html, /ieshortcut:\s*\{ type: 'shortcut', name: 'online'/, 'Desktop browser shortcut is named online');
assert.match(html, /id="menu-browser">Internet Explorer<\/div>/, 'Start menu retains Internet Explorer');
const section = (start, end) => {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing site function: ' + start);
  return html.slice(first, last);
};
const scripts = [
  section('function imgIcon(', '\nfunction '),
  section('function getIcon(', '\nfunction getDesktopIconSize('),
  section('function slugifyPath(', '\nfunction migrateDesktopSyncStorage('),
  section('function normalizeManifestUrl(', '\nconst MP_LIBRARY_SOURCE_FOLDER_ID'),
  section('async function buildSyncedFileItem(', '\nasync function loadSyncChildren('),
  section('async function loadDesktopRootsFromManifest(', '\nconst FOLDER_ICON_SLOT_WIDTH')
].join('\n');

const calls = [];
const state = {
  URL, console, items: { desktop: { children: [] } }, trashItems: [],
  DESKTOP_FILE_DEFAULT_POSITIONS: {},
  migrateDesktopSyncStorage() {},
  toAssetUrl: value => value,
  fetch: async url => {
    calls.push(url);
    try {
      const body = fs.readFileSync(path.join(root, decodeURIComponent(url)), 'utf8');
      return { ok: true, json: async () => JSON.parse(body), text: async () => body };
    } catch (error) {
      if (error.code === 'ENOENT') return { ok: false, status: 404 };
      throw error;
    }
  }
};
vm.createContext(state);
vm.runInContext(scripts, state);

(async () => {
  const folder = 'content/desktop/interface/issues 1';
  const name = 'i.n.t.e.r.f.a.c.e..url';
  const expected = 'https://pub-9ec55d6c3c604b20833d378e6ea0fd12.r2.dev/issues/1/i.n.t.e.r.f.a.c.e.pdf';
  const folderManifest = JSON.parse(fs.readFileSync(path.join(root, folder, 'manifest.json'), 'utf8'));
  const entry = folderManifest.find(item => item.name === name);
  assert(entry, 'Folder manifest retains the shortcut');
  const folderShortcut = await state.buildSyncedFileItem(folder, entry, entry.modified);
  assert.equal(folderShortcut.url, expected);
  assert.equal(folderShortcut.action, 'browser-url');

  state.items.interface = {
    type: 'folder', name: 'I.N.T.E.R.F.A.C.E.', syncFolder: 'content/desktop/interface'
  };
  state.items.desktop.children = ['interface'];
  await state.loadDesktopRootsFromManifest();
  const id = 'content__' + state.slugifyPath(name);
  const shortcut = state.items[id];
  assert(!state.items.desktop.children.includes('interface'), 'Desktop omits the Interface folder');
  assert(state.items.desktop.children.includes('catscans'), 'Other desktop folders remain visible');
  assert(state.items.desktop.children.includes(id), 'Desktop contains the shortcut');
  assert.equal(shortcut.url, expected);
  assert.equal(shortcut.action, folderShortcut.action);
  assert.equal(shortcut.name, folderShortcut.name);
  assert.equal(shortcut.thumb, folderShortcut.thumb);
  assert(state.getIcon(shortcut, 96).includes(folderShortcut.thumb), 'Desktop uses the original thumbnail');
  assert(calls.includes('content/desktop/' + name), 'Desktop reads the shortcut file');

  state.items.desktop.children = ['interface'];
  await state.loadDesktopRootsFromManifest();
  assert(!state.items.desktop.children.includes('interface'), 'Existing desktop overrides do not restore the folder');
  assert(state.items.desktop.children.includes(id), 'Existing desktop overrides receive the new shortcut');
  assert(!state.items.desktop.children.includes('solitaireshortcut'), 'Solitaire is not repinned to the desktop');
  state.trashItems.push({ id, parentId: 'desktop' });
  state.items.desktop.children = state.items.desktop.children.filter(child => child !== id);
  await state.loadDesktopRootsFromManifest();
  assert(!state.items.desktop.children.includes(id), 'A trashed desktop shortcut stays in the trash');

  const layoutCode = section('const DESKTOP_LEFT_GRID_JITTER', '\nfunction desktopSlotPosition(');
  const layout = {
    items: { desktop: { children: ['mycomputershortcut', 'chromashortcut', 'ieshortcut', id] },
      mycomputershortcut: { type:'shortcut', name:'My Computer' },
      chromashortcut: { type:'shortcut', name:'technochrome' },
      ieshortcut: { type:'shortcut', name:'online' },
      [id]: shortcut },
    window: { innerWidth: 1280, innerHeight: 900 }, IS_NESTED_PAGE: false,
    DESKTOP_ICON_WIDTH: 190, DESKTOP_ICON_LABEL_HEIGHT: 56,
    DESKTOP_ICON_MIN_MARGIN: 4, DESKTOP_TASKBAR_HEIGHT: 30, DESKTOP_TASKBAR_GAP: 4,
    getDesktopIconSize: () => 96,
    getItemDisplayName: (itemId, item) => item.name
  };
  vm.createContext(layout);
  vm.runInContext(layoutCode, layout);
  assert(vm.runInContext("DESKTOP_LEFT_REQUIRED_LABELS.has('online')", layout), 'online remains a prioritized desktop label');
  assert(!vm.runInContext("DESKTOP_LEFT_REQUIRED_LABELS.has('internet explorer')", layout), 'The old browser label is no longer prioritized');
  const positions = layout.buildChaoticDesktopDefaultLayout().byId;
  assert(positions.ieshortcut, 'Online keeps its desktop layout position');
  assert(positions[id].left <= positions.chromashortcut.left, 'Interface shortcut is prioritized in the desktop grid');
  assert(positions[id].top < 900 - 30 - 56, 'Interface shortcut is within the visible desktop');

  const browserCode = section('function openBrowserUrlItem(', '\nfunction openBrowserWindow(') +
    section('function openBrowserWindow(', '\n/* ---------- context menu');
  function element() {
    return {
      style: {}, classList: { toggle() {} }, listeners: {}, clientWidth: 600, clientHeight: 500,
      appendChild() {}, querySelector: () => element(), querySelectorAll: () => [],
      addEventListener(type, handler) { this.listeners[type] = handler; }
    };
  }
  const nodes = {};
  const browser = {
    window: { innerWidth: 1280, innerHeight: 900, matchMedia: () => ({ matches:false }) },
    location: { origin:'http://localhost' },
    document: {
      createElement: element,
      getElementById: id => nodes[id] || (nodes[id] = element())
    },
    openWindows: {}, cascade: 0, console,
    ieHomeUrl: () => 'https://example.com/',
    ieLandingUrl: () => 'https://en.wikipedia.org/wiki/Example',
    WINNER_PAGE_URL: 'data:image/gif;base64,abc', IE_SHORTCUT_ICON: '',
    addTaskbarEntry() {}, bringToFront() {}, attachMaximizeHandlers() {}, makeDraggable() {},
    imgIcon: () => '',
    toggleMinimize(id) { browser.openWindows[id].minimized = !browser.openWindows[id].minimized; }
  };
  vm.createContext(browser);
  vm.runInContext(browserCode, browser);
  vm.runInContext(section('function openChildItem(', '\n/* ---------- content/ auto-sync folders'), browser);
  browser.openBrowserWindow();
  browser.openWindows.browser.minimized = true;
  browser.openChildItem('folder-shortcut', folderShortcut, 'issues');
  assert.equal(nodes['ie-frame'].src, expected, 'Existing browser navigates to the PDF');
  assert.equal(nodes['ie-address'].value, expected, 'Browser address displays the PDF');
  assert.equal(browser.openWindows.browser.minimized, false, 'Existing minimized browser is restored');
  nodes['ie-back'].listeners.click();
  assert.equal(nodes['ie-frame'].src, 'https://en.wikipedia.org/wiki/Example', 'Back returns to the previous page');
  browser.openChildItem(id, shortcut, 'desktop');
  assert.equal(nodes['ie-frame'].src, expected, 'Desktop shortcut opens the same PDF');
  nodes['ie-back'].listeners.click();
  browser.openBrowserWindow();
  assert.equal(nodes['ie-frame'].src, 'https://en.wikipedia.org/wiki/Example', 'Opening browser without URL keeps its current page');
  console.log('Interface folder and desktop shortcut checks passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
