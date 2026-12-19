const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing ' + start);
  return html.slice(first, last);
}
const state = {};
for (const name of ['FOLDER_ICON', 'NOTEPAD_ICON', 'LIVVYAM_ICON', 'IE_SHORTCUT_ICON',
  'SOLITAIRE_SHORTCUT_ICON', 'WATCHTHISBABY_ICON', 'PAINT_SHORTCUT_ICON', 'CHROMA_SHORTCUT_ICON',
  'RLD_SHORTCUT_ICON', 'ECHO_TRAIL_SHORTCUT_ICON', 'COLORMIXER95_SHORTCUT_ICON',
  'MY_COMPUTER_ICON', 'MP3_ICON', 'MOVIE_ICON', 'PDF_ICON', 'TRASH_ICON_EMPTY', 'TRASH_ICON_FULL']) state[name] = name;
vm.createContext(state);
vm.runInContext(
  section('function imgIcon(', '\nconst MP3_ICON') +
  section('function getIcon(', '\n/* ---------- site map ---------- */') +
  section('function trashIconMarkup(', '\nlet trashItems ='), state);
const cases = [
  { type: 'folder' }, { type: 'text' }, { type: 'audio' }, { type: 'video' },
  { type: 'picture', file: 'photo.jpg' }, { type: 'pdf' },
  ...['notepad', 'notepadshortcut', 'livvyam', 'ieshortcut', 'solitaireshortcut',
    'watchthisbaby', 'paintshortcut', 'chromashortcut', 'rldshortcut',
    'echotrailshortcut', 'colormixer95shortcut', 'mycomputershortcut']
    .map(customIcon => ({ type: 'shortcut', customIcon, iconSize: 96 }))
];
for (const size of [20, 64, 96]) for (const item of cases) {
  const markup = state.getIcon(item, size);
  assert(markup.includes('width:' + size + 'px;height:' + size + 'px;'), JSON.stringify(item));
  assert(markup.includes('object-fit:contain;'));
  assert.equal(state.getDesktopIconSize(item), state.getDesktopIconSize({ type: 'folder' }));
}
for (const full of [false, true]) {
  const size = state.getDesktopIconSize();
  assert(state.trashIconMarkup(size, full).includes('width:' + size + 'px;height:' + size + 'px;'));
}
console.log('Icon sizing is consistent across item types and contexts.');
