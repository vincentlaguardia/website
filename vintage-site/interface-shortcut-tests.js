const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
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

  await state.loadDesktopRootsFromManifest();
  const id = 'content__' + state.slugifyPath(name);
  const shortcut = state.items[id];
  assert(state.items.desktop.children.includes(id), 'Desktop contains the shortcut');
  assert.equal(shortcut.url, expected);
  assert.equal(shortcut.action, folderShortcut.action);
  assert.equal(shortcut.name, folderShortcut.name);
  assert.equal(shortcut.thumb, folderShortcut.thumb);
  assert(state.getIcon(shortcut, 96).includes(folderShortcut.thumb), 'Desktop uses the original thumbnail');
  assert(calls.includes('content/desktop/' + name), 'Desktop reads the shortcut file');

  state.items.desktop.children = [];
  await state.loadDesktopRootsFromManifest();
  assert(state.items.desktop.children.includes(id), 'Existing desktop overrides receive the new shortcut');
  state.trashItems.push({ id, parentId: 'desktop' });
  state.items.desktop.children = state.items.desktop.children.filter(child => child !== id);
  await state.loadDesktopRootsFromManifest();
  assert(!state.items.desktop.children.includes(id), 'A trashed desktop shortcut stays in the trash');
  console.log('Interface folder and desktop shortcut checks passed.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
