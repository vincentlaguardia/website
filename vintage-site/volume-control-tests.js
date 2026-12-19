const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing volume control code');
  return html.slice(first, last);
}
function element() {
  const listeners = {}, attributes = {}, classes = new Set(), styles = {};
  return {
    listeners, attributes, styles, value: '100', offsetWidth: 300, title: '',
    style: { setProperty: (key, value) => { styles[key] = value; } },
    classList: {
      toggle(name, force) {
        const enabled = force === undefined ? !classes.has(name) : force;
        if (enabled) classes.add(name); else classes.delete(name);
        return enabled;
      },
      contains: name => classes.has(name),
      remove: name => classes.delete(name)
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    setAttribute: (name, value) => { attributes[name] = value; },
    getBoundingClientRect: () => ({ right: 400 }),
    contains: target => target === this,
    focus() { this.focused = true; }
  };
}
const ids = ['vol-btn', 'vol-popup', 'vol-slider', 'vol-percent', 'vol-mute-btn', 'vol-wave1', 'vol-wave2', 'vol-x'];
const els = Object.fromEntries(ids.map(id => [id, element()]));
els['vol-popup'].contains = target => target === els['vol-popup'] || target === els['vol-slider'];
els['vol-btn'].contains = target => target === els['vol-btn'];
const handlers = {}, windowHandlers = {}, media = [{ volume: 1 }, { volume: 1 }], player = { volume: 1 };
const context = {
  document: {
    getElementById: id => els[id],
    querySelectorAll: () => media,
    addEventListener: (type, handler) => { handlers[type] = handler; }
  },
  window: { innerWidth: 420, addEventListener: (type, handler) => { windowHandlers[type] = handler; } },
  mpAudio: player
};
vm.runInNewContext(section('/* ---------- system volume ---------- */', '\n// Handle messages from the Technochrome'), context);
const slider = els['vol-slider'], popup = els['vol-popup'], mute = els['vol-mute-btn'], btn = els['vol-btn'];
btn.listeners.click();
assert.equal(popup.classList.contains('open'), true);
assert.equal(btn.attributes['aria-expanded'], 'true');
assert.equal(popup.style.left, '100px');
slider.value = '35';
slider.listeners.input();
assert.equal(player.volume, 0.35);
assert(media.every(item => item.volume === 0.35));
assert.equal(popup.styles['--vol-progress'], '35%');
assert.equal(els['vol-percent'].textContent, '35%');
assert.equal(slider.attributes['aria-valuetext'], '35 percent');
mute.listeners.click();
assert.equal(player.volume, 0);
assert.equal(mute.attributes['aria-pressed'], 'true');
assert.equal(popup.classList.contains('extinguished'), true);
mute.listeners.click();
assert.equal(player.volume, 0.35);
mute.listeners.click();
slider.value = '70';
slider.listeners.input();
assert.equal(player.volume, 0.7);
assert.equal(mute.attributes['aria-pressed'], 'false');
slider.value = '0';
slider.listeners.input();
assert.equal(player.volume, 0);
assert.equal(popup.classList.contains('extinguished'), true);
slider.value = '100';
slider.listeners.input();
assert.equal(player.volume, 1);
assert.equal(popup.styles['--vol-progress'], '100%');
assert.equal(popup.classList.contains('extinguished'), false);
handlers.keydown({ key: 'Escape' });
assert.equal(popup.classList.contains('open'), false);
assert.equal(btn.focused, true);
assert.equal(btn.attributes['aria-expanded'], 'false');
btn.listeners.click();
context.window.innerWidth = 250;
windowHandlers.resize();
assert.equal(popup.style.left, '8px');
handlers.mousedown({ target: {} });
assert.equal(popup.classList.contains('open'), false);

let desktopDown;
const desktopContext = {
  desktopEl: { addEventListener: (type, handler) => { desktopDown = handler; } },
  rubberActive: false, rubberMoved: false, rubberStartX: 0, rubberStartY: 0
};
vm.runInNewContext(section("    desktopEl.addEventListener('mousedown', e => {", "\n    document.addEventListener('mousemove', e => {"), desktopContext);
let prevented = false;
desktopDown({ button: 0, target: { closest: selector => selector.includes('#vol-popup') }, preventDefault() { prevented = true; } });
assert.equal(prevented, false, 'Desktop selection must not cancel slider interaction');
desktopDown({ button: 0, target: { closest: () => false }, clientX: 10, clientY: 10, preventDefault() { prevented = true; } });
assert.equal(prevented, true, 'Blank desktop selection still starts');

console.log('Taskbar volume, mute, popup, and desktop pointer handling work.');
