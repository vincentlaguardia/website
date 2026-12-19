const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
function section(start, end) {
  const first = html.indexOf(start), last = html.indexOf(end, first);
  assert(first >= 0 && last > first, 'Missing volume control code');
  return html.slice(first, last);
}
for (const [start, end] of [
  ['  .vol-joint {', '  .vol-ember {'],
  ['  .vol-ember {', '  .vol-ember svg'],
  ['  .vol-smoke {', '  .vol-smoke svg']
]) {
  assert.doesNotMatch(section(start, end), /transition\s*:/, 'The burn edge follows the slider without lag');
}
assert.match(html, /#vol-popup\.open \.vol-smoke path \{ animation: vol-smoke-rise/);
assert.match(html, /@keyframes vol-smoke-rise\s*\{[\s\S]*?stroke-dashoffset:\s*-40/);
assert.match(html, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*#vol-popup\.open \.vol-smoke path \{ animation: none/);
const popupCss = section('  #vol-popup {', '  #vol-popup.open');
const artCss = section('  .vol-joint-art {', '  .vol-filter {');
const filterCss = section('  .vol-filter {', '  .vol-joint {');
const popupWidth = Number(popupCss.match(/width: min\(([\d.]+)px/)[1]);
const artLeft = Number(artCss.match(/left: ([\d.]+)px/)[1]);
const artRight = Number(artCss.match(/right: ([\d.]+)px/)[1]);
const filterWidth = Number(filterCss.match(/width: ([\d.]+)px/)[1]);
assert(Math.abs(popupWidth - artLeft - artRight + filterWidth - 380) < .001,
  'The complete joint including filter matches the 380px media player width');
assert.equal(filterWidth, 40, 'Filter extends 8px farther left');
assert.match(popupCss, /calc\(100vw - 16px\)/, 'Joint still fits narrow mobile viewports');
const paper = section('        <svg class="vol-joint"', '        <span class="vol-ember"');
assert.equal((paper.match(/M0 14\.75 Q45 14/g) || []).length, 2, 'Paper and clipping share the thicker taper');
assert.equal((37.25 - 14.75) / (35 - 17), 1.25, 'Filter-end girth increases exactly 25%');
assert.match(section('        <svg class="vol-filter"', '        <svg class="vol-joint"'),
  /L44 37\.25 L44 14\.75/, 'Filter meets the widened paper edge');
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
    focus() { this.focused = true; },
    setPointerCapture(id) { this.capturedPointer = id; }
  };
}
const ids = ['vol-btn', 'vol-popup', 'vol-slider', 'vol-joint-art', 'vol-ashes', 'vol-wave1', 'vol-wave2', 'vol-x'];
const els = Object.fromEntries(ids.map(id => [id, element()]));
els['vol-popup'].offsetWidth = 403.8;
els['vol-joint-art'].getBoundingClientRect = () => ({ left: 100, top: 500, width: 200, height: 36 });
els['vol-popup'].contains = target => target === els['vol-popup'] || target === els['vol-slider'];
els['vol-btn'].contains = target => target === els['vol-btn'];
const particles = [], animations = [];
els['vol-ashes'].appendChild = particle => { particles.push(particle); };
Object.defineProperty(els['vol-ashes'], 'childElementCount', { get: () => particles.length });
Object.defineProperty(els['vol-ashes'], 'firstElementChild', { get: () => particles[0] });
let reducedMotion = false;
const handlers = {}, windowHandlers = {}, media = [{ volume: 1 }, { volume: 1 }], player = { volume: 1 };
const context = {
  document: {
    getElementById: id => els[id],
    querySelectorAll: () => media,
    createElement() {
      const particle = element();
      particle.animate = (frames, options) => {
        const animation = { frames, options, particle };
        animations.push(animation);
        return animation;
      };
      particle.remove = () => {
        const index = particles.indexOf(particle);
        if (index >= 0) particles.splice(index, 1);
      };
      return particle;
    },
    addEventListener: (type, handler) => { handlers[type] = handler; }
  },
  window: {
    innerWidth: 420, innerHeight: 600, matchMedia: () => ({ matches: reducedMotion }),
    addEventListener: (type, handler) => { windowHandlers[type] = handler; }
  },
  mpAudio: player, mpVolumeNode: null, mpSystemVolume: 1
};
vm.runInNewContext(section('/* ---------- system volume ---------- */', '\n// Handle messages from the Technochrome'), context);
const slider = els['vol-slider'], popup = els['vol-popup'], btn = els['vol-btn'];
assert.equal(popup.styles['--vol-ember-height'], '24.72px', 'Ember wraps the wide end at full volume');
btn.listeners.click();
assert.equal(popup.classList.contains('open'), true);
assert.equal(btn.attributes['aria-expanded'], 'true');
assert.equal(popup.style.left, '8px');
slider.value = '35';
slider.listeners.input();
assert.equal(player.volume, 0.35);
assert(media.every(item => item.volume === 0.35));
assert.equal(popup.styles['--vol-progress'], '35%');
assert.equal(slider.attributes['aria-valuetext'], '35 percent');
assert(animations.length > 0 && animations.every(animation => animation.options.direction === 'normal'),
  'Lowering the volume makes ash fall');
assert(animations.every(animation => animation.frames[1].transform.includes('94px')),
  'Ash falls beyond the viewport bottom');
const fragments = animations.map(animation => animation.particle);
assert(new Set(fragments.map(fragment => fragment.style.clipPath)).size >= 4,
  'Ash has multiple irregular angular silhouettes');
assert(fragments.every(fragment => fragment.style.clipPath.startsWith('polygon(')));
assert.deepEqual(new Set(fragments.map(fragment => fragment.style.background)),
  new Set(['#171717', '#383838', '#656565', '#a3a3a3', '#d2d2d2']),
  'Ash mixes black specks with dark and light gray fragments');
assert(fragments.some(fragment => fragment.style.width === '2px'), 'Ash includes small black specks');
assert(new Set(fragments.map(fragment => fragment.style.width + fragment.style.height)).size > 4,
  'Ash fragments vary in proportions');
assert(new Set(animations.map(animation => animation.frames[0].transform)).size > 4,
  'Ash fragments start at varied angles');
const fallingCount = animations.length;
slider.value = '70';
slider.listeners.input();
assert.equal(player.volume, 0.7);
assert(animations.slice(fallingCount).every(animation => animation.options.direction === 'reverse'),
  'Raising the volume reverses the ash animation');
slider.value = '0';
slider.listeners.input();
assert.equal(player.volume, 0);
assert.equal(slider.attributes['aria-valuetext'], '0 percent, muted');
assert.equal(popup.styles['--vol-ember-height'], '15.45px', 'Ember fits the 25% thicker end at the filter');
assert(animations.every(animation => parseFloat(animation.particle.style.left) >= 100),
  'Ash does not originate beyond the filter');
reducedMotion = true;
const beforeReduced = animations.length;
slider.value = '100';
slider.listeners.input();
assert.equal(player.volume, 1);
assert.equal(popup.styles['--vol-progress'], '100%');
assert.equal(animations.length, beforeReduced, 'Reduced motion disables falling ash');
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
btn.listeners.click();
let touchPrevented = false;
slider.listeners.pointerdown({
  pointerType: 'touch', isPrimary: true, button: 0, pointerId: 7, clientX: 200,
  preventDefault() { touchPrevented = true; }
});
assert(touchPrevented && slider.capturedPointer === 7, 'Touch slider captures the drag');
assert.equal(player.volume, 0.5, 'Touching the joint sets the volume immediately');
slider.listeners.pointermove({ pointerId: 8, clientX: 300 });
assert.equal(player.volume, 0.5, 'Other fingers cannot change the active drag');
slider.listeners.pointermove({ pointerId: 7, clientX: 50 });
assert.equal(player.volume, 0, 'Touch dragging beyond the filter mutes');
slider.listeners.pointermove({ pointerId: 7, clientX: 350 });
assert.equal(player.volume, 1, 'Touch dragging beyond the tip clamps to full volume');
slider.listeners.pointercancel({ pointerId: 7 });
slider.listeners.pointermove({ pointerId: 7, clientX: 100 });
assert.equal(player.volume, 1, 'Canceled touches no longer change volume');
context.mpVolumeNode = { gain: { value: 1 } };
slider.value = '35';
slider.listeners.input();
assert.equal(context.mpVolumeNode.gain.value, 0.35, 'Web Audio gain controls mobile playback volume');
assert.equal(player.volume, 1, 'Gain control avoids double attenuation');
assert.equal(context.mpSystemVolume, 0.35, 'Volume is available when the audio graph initializes later');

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

console.log('Taskbar volume, reversible ash, popup, and desktop pointer handling work.');
