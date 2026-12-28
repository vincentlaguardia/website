const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.match(html, /ieshortcut:\s*\{ type: 'shortcut', name: 'enternet ixplorer'/, 'Desktop browser shortcut is renamed');
assert.match(html, /id="menu-browser">enternet ixplorer<\/div>/, 'Programs menu uses the new name');
assert.match(html, /<span class="title-text">enternet ixplorer<\/span>/, 'Browser window uses the new name');
assert.match(html, /label: 'enternet ixplorer',category: 'App'/, 'Search uses the new name');
assert.match(html, /clipcuttershortcut:\s*\{ type: 'shortcut', name: 'Clip Cutter', customIcon: 'clipcuttershortcut', action: 'clipcutter'/,
  'Clip Cutter is a desktop app shortcut');
assert.match(html, /children: \[[^\]]*'clipcuttershortcut'/, 'Clip Cutter is pinned to the desktop');
assert.match(html, /apps\/clip-cutter\/index\.html\?embedded=1/, 'Clip Cutter opens the integrated site app');
assert.match(html, /action === 'clipcutter'\) openClipCutterWindow\(\)/, 'Opening the shortcut launches Clip Cutter');
const clipCutterIcon = fs.readFileSync(path.join(root, 'content/_assets/private/clip-cutter-icon.svg'), 'utf8');
assert.match(clipCutterIcon, /<svg/);
const rldIcon = fs.readFileSync(path.join(root, 'content/_assets/private/rld-shortcut-icon.svg'), 'utf8');
assert.doesNotMatch(rldIcon, /<rect x="(?:35|38|40)" y="(?:41|46|51)"/, 'RLD label no longer contains horizontal stripes');
const clipCutterHtml = fs.readFileSync(path.join(root, 'apps/clip-cutter/index.html'), 'utf8');
assert.match(clipCutterHtml, /id="youtube-url"/, 'Clip Cutter accepts a YouTube link');
assert.match(clipCutterHtml, /id="create-link"/, 'Clip Cutter can create a shareable YouTube clip link');
assert.equal((clipCutterHtml.match(/id="timeline"/g) || []).length, 1, 'Clip Cutter has one timeline');
assert.doesNotMatch(clipCutterHtml, /type="range"/, 'Clip Cutter does not use separate start and end sliders');
assert.match(clipCutterHtml, /id="install-command"[^>]*install-clip-cutter\.sh/, 'Clip Cutter shows the Mac install command');
const youtubeHelpers = vm.runInNewContext(
  clipCutterHtml.match(/function parseYouTubeId\(value\) \{[\s\S]*?\n  \}/)[0] + '\n' +
    clipCutterHtml.match(/function buildYouTubeClipUrl\(videoId, selection\) \{[\s\S]*?\n  \}/)[0] +
    '\n({ parseYouTubeId, buildYouTubeClipUrl })',
  { URL }
);
assert.equal(youtubeHelpers.parseYouTubeId('https://youtu.be/abcdefghijk?t=3'), 'abcdefghijk',
  'YouTube short links resolve to a video ID');
assert.equal(youtubeHelpers.parseYouTubeId('https://example.com/watch?v=abcdefghijk'), '',
  'Non-YouTube links are rejected');
assert.equal(youtubeHelpers.buildYouTubeClipUrl('abcdefghijk', { start: 12.4, end: 17.1 }),
  'https://www.youtube.com/embed/abcdefghijk?start=12&end=18', 'YouTube clip links include the selected interval');
assert.match(html, /const ABOUT_ME_PATH = 'content\/desktop\/miscinfo\/aboutme\.txt';/, 'About Me uses the misc info file path');
assert.match(html, /const ABOUT_ME_ID = 'sync__content_desktop_miscinfo_aboutme_txt';/, 'About Me shares its synced file ID');
assert.match(html, /documents:\s*\{[^}]*children: \[ABOUT_ME_ID\]/, 'Documents references the shared About Me file');
assert.match(html, /\[ABOUT_ME_ID\]: \{ type: 'text', name: 'aboutme\.txt', iconType: 'text', filePath: ABOUT_ME_PATH, file: toAssetUrl\(ABOUT_ME_PATH\)/,
  'Documents uses the same file URL as the misc info entry');
const browserIcon = vm.runInNewContext(html.match(/const IE_SHORTCUT_ICON = [\s\S]*?;\n/)[0] + '\nIE_SHORTCUT_ICON');
assert.match(browserIcon, /^data:image\/png;base64,/);
assert.deepEqual(Buffer.from(browserIcon.split(',')[1], 'base64').subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
const section = (start, end) => {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing site function: ' + start);
  return html.slice(first, last);
};
assert.doesNotMatch(html, /id="menu-mycomputer"/, 'Programs menu omits My Computer');
assert.doesNotMatch(html, /label: 'My Computer',\s+category: 'App'/, 'Search omits My Computer');
const saved = {
  'site-custom-folders': JSON.stringify({
    copy: { type: 'shortcut', name: 'Copy', action: 'mycomputer' },
    folder: { type: 'folder', name: 'Kept', children: [] }
  }),
  'site-children-overrides': JSON.stringify({
    desktop: ['mycomputershortcut', 'copy', 'ieshortcut'],
    folder: { children: ['copy', 'other'], modified: 'yesterday' }
  }),
  'site-trash': JSON.stringify([{ id: 'mycomputershortcut', parentId: 'desktop' }, { id: 'other', parentId: 'folder' }])
};
const migration = {
  items: { desktop: { children: ['ieshortcut'] }, ieshortcut: {}, other: {} },
  localStorage: { getItem: key => saved[key] || null, setItem: (key, value) => { saved[key] = value; } }
};
vm.createContext(migration);
vm.runInContext(
  section('let customFolders = {};', "\nconst FOLDER_ICON_POS_KEY") + '\n' +
  section('let trashItems = [];', '\nfunction saveTrash()'),
  migration
);
assert.deepEqual(Array.from(migration.items.desktop.children), ['ieshortcut'], 'Saved desktop removes old shortcuts');
assert.deepEqual(Array.from(migration.items.folder.children), ['other'], 'Saved folders remove copied shortcuts');
assert.deepEqual(JSON.parse(saved['site-children-overrides']).folder, { children: ['other'], modified: 'yesterday' });
assert(!JSON.parse(saved['site-custom-folders']).copy, 'Copied shortcuts are not restored on a later visit');
assert.deepEqual(JSON.parse(saved['site-trash']), [{ id: 'other', parentId: 'folder' }], 'Trash keeps unrelated items');
const recent = {
  localStorage: { getItem: () => JSON.stringify([
    { label: 'My Computer', category: 'App' },
    { label: 'My Computer', category: 'File', _recentMeta: { type: 'file' } },
    { label: 'Paint', category: 'App' }
  ]) },
  SPOTLIGHT_COMMANDS: [{ label: 'Paint', action() {} }],
  RECENT_STORAGE_KEY: 'spotlight-recent'
};
vm.createContext(recent);
vm.runInContext(section('function loadRecentItems()', '\n  function saveRecentItem('), recent);
assert.deepEqual(Array.from(recent.loadRecentItems(), item => item.category), ['File', 'App'],
  'Recent search removes only the old command, not similarly named files');
const scripts = [
  section('function imgIcon(', '\nfunction '),
  section('function getIcon(', '\nfunction getDesktopIconSize('),
  section('function slugifyPath(', '\nfunction toAssetUrl('),
  section('function normalizeManifestUrl(', '\nconst MP_LIBRARY_SOURCE_FOLDER_ID'),
  section('const MP_LIBRARY_SOURCE_FOLDER_ID', '\nasync function buildSyncedFileItem('),
  section('async function buildSyncedFileItem(', '\nasync function loadSyncChildren('),
  section('async function loadSyncChildren(', '\nasync function openSyncFolder('),
  section('async function loadDesktopRootsFromManifest(', '\nconst FOLDER_ICON_SLOT_WIDTH')
].join('\n');

const calls = [];
const migrationWrites = {};
const albumName = 'd  e    x       y [tzr001]';
const albumPath = 'content/desktop/Talazuri/albums/' + albumName;
const albumId = 'sync__content_desktop_talazuri_albums_d_e_x_y_tzr001';
const state = {
  URL, console, NOTEPAD_ICON: 'notepad', IE_SHORTCUT_ICON: browserIcon, CLIP_CUTTER_ICON: 'clip-cutter-icon.svg',
  items: {
    desktop: { children: [] },
    clipcuttershortcut: {
      type: 'shortcut', name: 'Clip Cutter', customIcon: 'clipcuttershortcut',
      action: 'clipcutter'
    }
  },
  trashItems: [],
  DEXY_ALBUM_ID: albumId, ABOUT_ME_ID: 'sync__content_desktop_miscinfo_aboutme_txt',
  childrenOverrides: {}, folderIconPositions: {},
  localStorage: { setItem(key, value) { migrationWrites[key] = value; } },
  saveFolderIconPositions() {},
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
state.childrenOverrides = { documents: { children: ['readme', 'another-file'] } };
state.folderIconPositions = { documents: { readme: { left: 10, top: 20 } } };
state.migrateDesktopSyncStorage();
const aboutMeId = 'sync__content_desktop_miscinfo_aboutme_txt';
assert.deepEqual(Array.from(state.childrenOverrides.documents.children), [aboutMeId, 'another-file'],
  'Saved Documents layouts migrate the legacy About Me reference');
assert.equal(state.folderIconPositions.documents[aboutMeId].left, 10,
  'Saved About Me icon positions migrate with the file reference');
assert(!Object.hasOwn(state.folderIconPositions.documents, 'readme'),
  'Migrated icon positions do not retain the old About Me ID');
assert.equal(JSON.parse(migrationWrites['site-children-overrides']).documents.children[0], aboutMeId,
  'The migrated Documents layout is persisted');
assert(state.getIcon({ type: 'shortcut', customIcon: 'ieshortcut' }, 32).includes(browserIcon),
  'Desktop browser shortcut uses the new artwork');
assert(state.getIcon({ type: 'shortcut', customIcon: 'clipcuttershortcut' }, 32).includes('clip-cutter-icon.svg'),
  'Clip Cutter shortcut uses its custom artwork');
state.items[albumId] = { type: 'folder', name: albumName, syncFolder: albumPath, children: [] };

(async () => {
  assert.equal('sync__' + state.slugifyPath(albumPath), albumId, 'Desktop and records use the same album ID');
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
  assert(state.items.desktop.children.includes('clipcuttershortcut'), 'Clip Cutter is pinned for existing desktop layouts');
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
  assert(state.items.desktop.children.includes(albumId), 'Album is added to existing desktop layouts');
  state.trashItems.push({ id: albumId, parentId: 'desktop' });
  state.items.desktop.children = state.items.desktop.children.filter(child => child !== albumId);
  await state.loadDesktopRootsFromManifest();
  assert(!state.items.desktop.children.includes(albumId), 'A trashed desktop album stays in the trash');
  state.trashItems.push({ id, parentId: 'desktop' });
  state.items.desktop.children = state.items.desktop.children.filter(child => child !== id);
  await state.loadDesktopRootsFromManifest();
  assert(!state.items.desktop.children.includes(id), 'A trashed desktop shortcut stays in the trash');

  const layoutCode = section('const DESKTOP_LEFT_GRID_JITTER', '\nfunction desktopSlotPosition(');
  const mp3Id = state.items.desktop.children.find(child => state.items[child] && state.items[child].type === 'audio');
  assert(mp3Id, 'Desktop contains the existing MP3');
  const layout = {
    items: { desktop: { children: ['mycomputershortcut', 'chromashortcut', 'ieshortcut', id, 'clipcuttershortcut', mp3Id] },
      mycomputershortcut: { type:'shortcut', name:'My Computer' },
      chromashortcut: { type:'shortcut', name:'technochrome' },
      ieshortcut: { type:'shortcut', name:'enternet ixplorer' },
      clipcuttershortcut: { type:'shortcut', name:'Clip Cutter' },
      [id]: shortcut, [mp3Id]: state.items[mp3Id] },
    window: { innerWidth: 1280, innerHeight: 900 }, IS_NESTED_PAGE: false,
    DESKTOP_ICON_WIDTH: 190, DESKTOP_ICON_LABEL_HEIGHT: 56,
    DESKTOP_ICON_MIN_MARGIN: 4, DESKTOP_TASKBAR_HEIGHT: 30, DESKTOP_TASKBAR_GAP: 4,
    getDesktopIconSize: () => 96,
    getItemDisplayName: (itemId, item) => item.name
  };
  vm.createContext(layout);
  vm.runInContext(layoutCode, layout);
  assert(vm.runInContext("DESKTOP_LEFT_REQUIRED_LABELS.has('enternet ixplorer')", layout), 'Browser remains a prioritized desktop label');
  assert(!vm.runInContext("DESKTOP_LEFT_REQUIRED_LABELS.has('internet explorer')", layout), 'The old browser label is no longer prioritized');
  assert(layout.resolveDesktopLeftGridItemIds(layout.items.desktop.children).includes('clipcuttershortcut'),
    'Clip Cutter is prioritized in the desktop app grid');
  assert(layout.resolveDesktopLeftGridItemIds(layout.items.desktop.children).includes(mp3Id), 'The desktop MP3 belongs to the app grid');
  const positions = layout.buildChaoticDesktopDefaultLayout().byId;
  assert(positions.ieshortcut, 'Browser keeps its desktop layout position');
  assert(positions[id].left <= positions.chromashortcut.left, 'Interface shortcut is prioritized in the desktop grid');
  assert(positions[id].top < 900 - 30 - 56, 'Interface shortcut is within the visible desktop');

  const albumsId = 'test-albums';
  state.items[albumsId] = { type: 'folder', syncFolder: 'content/desktop/Talazuri/albums', children: [] };
  await state.loadSyncChildren(albumsId);
  assert(state.items[albumsId].children.includes(albumId), 'Records albums contains the desktop album');
  vm.runInContext('let mpPlaylist = [];\n' +
    section('async function mpDiscoverAudioItems(', '\nasync function mpBuildAllPlaylist('), state);
  await state.mpBuildPlaylist();
  const playlist = vm.runInContext('mpPlaylist', state);
  assert.equal(playlist.length, 5, 'The default playlist contains all five album tracks');
  assert.deepEqual(Array.from(playlist, trackId => Number(state.items[trackId].name.match(/\[track (\d+)/)[1])),
    [1, 2, 3, 4, 5], 'Default tracks follow their numbered titles');
  for (const trackId of playlist) {
    const track = state.items[trackId];
    assert.equal(fs.statSync(path.join(root, track.file)).size, track.size, 'Playlist points to the actual uploaded MP3');
  }
  const albumTracks = Array.from(state.items[albumId].children);
  assert.deepEqual(new Set(playlist), new Set(albumTracks), 'Desktop and records share the player track IDs');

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
  let clipCutterOpened = false;
  const browser = {
    window: { innerWidth: 1280, innerHeight: 900, matchMedia: () => ({ matches:false }) },
    location: { origin:'http://localhost' },
    document: {
      createElement: element,
      getElementById: id => nodes[id] || (nodes[id] = element())
    },
    openWindows: {}, cascade: 0, console,
    openClipCutterWindow() { clipCutterOpened = true; },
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
  browser.openChildItem('clipcuttershortcut', {
    type: 'shortcut', action: 'clipcutter'
  }, 'desktop');
  assert(clipCutterOpened, 'Desktop shortcut launches the integrated Clip Cutter window');
  const launcherDesktop = {
    children: [],
    appendChild(child) { this.children.push(child); }
  };
  function launcherElement() {
    return {
      style: {}, children: [], className: '', innerHTML: '',
      appendChild(child) { this.children.push(child); },
      addEventListener() {},
      querySelector() { return { addEventListener() {} }; }
    };
  }
  const launcher = {
    window: { innerWidth: 1280, innerHeight: 900 },
    document: {
      createElement: launcherElement,
      getElementById: id => id === 'taskbar' ? { offsetHeight: 30 } : launcherDesktop
    },
    openWindows: {}, CLIP_CUTTER_ICON: 'clip-cutter-icon.svg',
    ECHO_TRAIL_RIGHT_MARGIN: 12, ECHO_TRAIL_BOTTOM_GAP: 12,
    addTaskbarEntry() {}, attachMaximizeHandlers() {}, makeDraggable() {}, bringToFront() {},
    imgIcon: () => 'clip-cutter-taskbar-icon'
  };
  vm.createContext(launcher);
  vm.runInContext(section('function openClipCutterWindow()', '\nfunction openRldWindow('), launcher);
  launcher.openClipCutterWindow();
  assert.equal(launcherDesktop.children.length, 1, 'Clip Cutter opens one desktop app window');
  assert.match(launcherDesktop.children[0].children[1].innerHTML, /apps\/clip-cutter\/index\.html\?embedded=1/,
    'Clip Cutter window embeds the integrated app page');
  const miscFolder = 'content/desktop/miscinfo';
  const miscManifest = JSON.parse(fs.readFileSync(path.join(root, miscFolder, 'manifest.json')));
  const techSupportEntry = miscManifest.find(entry => entry.name === 'tech_support.txt');
  assert(techSupportEntry && techSupportEntry.type === 'file', 'Tech support is published as a file');
  const techSupport = await state.buildSyncedFileItem(miscFolder, techSupportEntry, techSupportEntry.modified);
  const aboutMeEntry = miscManifest.find(entry => entry.name === 'aboutme.txt');
  const aboutMe = await state.buildSyncedFileItem(miscFolder, aboutMeEntry, aboutMeEntry.modified);
  state.items.documents = { type: 'folder', name: 'Documents', children: [aboutMeId] };
  state.items.miscinfo = { type: 'folder', name: 'misc info', syncFolder: miscFolder, children: [] };
  await state.loadSyncChildren('miscinfo');
  assert(state.items.documents.children.includes(aboutMeId), 'Documents points to the shared About Me item');
  assert(state.items.miscinfo.children.includes(aboutMeId), 'Misc info points to the same About Me item');
  assert.equal(state.items[aboutMeId].file, aboutMe.file, 'Both folders use the misc info file URL');
  assert.equal(techSupport.type, 'text');
  assert.equal(state.getIcon(techSupport, 32), state.getIcon(aboutMe, 32), 'Both text files use the same Notepad icon');
  const techSupportText = fs.readFileSync(path.join(root, miscFolder, 'tech_support.txt'), 'utf8');
  assert.equal(Buffer.byteLength(techSupportText), techSupportEntry.size);
  let openedText;
  browser.items = { techSupport };
  browser.fetch = async url => {
    assert.equal(url, techSupport.file);
    return { text: async () => techSupportText };
  };
  browser.openNotepadWindow = (text, name) => { openedText = { text, name }; };
  browser.openChildItem('techSupport', techSupport, 'miscinfo');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(openedText.text, techSupportText, 'Opening tech support loads the actual text');
  assert.equal(openedText.name, 'tech_support.txt', 'Tech support opens in Notepad');
  const aboutMeText = fs.readFileSync(path.join(root, miscFolder, 'aboutme.txt'), 'utf8');
  browser.items = { [aboutMeId]: state.items[aboutMeId] };
  browser.fetch = async url => {
    assert.equal(url, state.items[aboutMeId].file);
    return { text: async () => aboutMeText };
  };
  browser.openChildItem(aboutMeId, browser.items[aboutMeId], 'documents');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(openedText.text, aboutMeText, 'Documents opens the shared About Me file');
  browser.openChildItem(aboutMeId, browser.items[aboutMeId], 'miscinfo');
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(openedText.text, aboutMeText, 'Misc info opens the same About Me file');
  assert.equal(openedText.name, 'aboutme.txt', 'Both locations open the same About Me filename');
  console.log('Interface and tech support Notepad checks passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
