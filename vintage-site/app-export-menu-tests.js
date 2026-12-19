const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
for (const path of ['chroma/index.html', 'echo-trail/index.html', 'rld/index.html',
  'colormixer95/colormixer95.html', 'macro-diary/index.html']) {
  const html = fs.readFileSync(__dirname + '/apps/' + path, 'utf8');
  assert.match(html, />Export to Desktop[^<]*</, path);
  assert.match(html, />Export to Your IRL Desktop[^<]*</, path);
}
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const entry = html.match(/\{ label: 'Export to Desktop', onClick: \(\) => addCustomPictureToDesktop[^\n]+/)[0].replace(/,$/, '');
let exported;
vm.runInNewContext('(' + entry + ').onClick()', {
  canvas: { toDataURL: type => { assert.equal(type, 'image/png'); return 'artwork'; } },
  addCustomPictureToDesktop: (...args) => { exported = args; }
});
assert.deepEqual(exported, ['paint-drawing.png', 'artwork', 'paint']);
assert.match(html, /\{ label: 'Export to Desktop',\s+onClick: doSaveToDesktop \}/);
assert.match(html, /\{ label: 'Export to Your IRL Desktop\.\.\.', onClick: doSaveAs \}/);
const embed = fs.readFileSync(__dirname + '/apps/macro-diary/embed.js', 'utf8');
const first = embed.indexOf("window.addEventListener('message', e => {");
const last = embed.indexOf('\n    });', first);
const messages = [], diarySource = {};
const host = {
  frame: { contentWindow: diarySource },
  window: { location: { origin: 'https://site.example' }, self: {}, top: {},
    parent: { postMessage: (data, origin) => messages.push({ data, origin }) } }
};
const handler = vm.runInNewContext('(e => {' + embed.slice(first + "window.addEventListener('message', e => {".length, last) + '\n})', host);
const data = { type: 'macro-diary-save-to-desktop', name: 'diary.jpg', dataUrl: 'data:image/jpeg;base64,art' };
handler({ origin: 'https://site.example', source: diarySource, data });
assert.equal(messages.length, 1, 'Embedded diary forwards virtual desktop exports');
handler({ origin: 'https://foreign.example', source: diarySource, data });
handler({ origin: 'https://site.example', source: {}, data });
assert.equal(messages.length, 1, 'Foreign senders cannot forward exports');
console.log('Relevant app export menus and Paint desktop export passed.');
