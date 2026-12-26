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
const artCss = section('  .vol-joint-art {', '  .vol-joint {');
const popupWidth = Number(popupCss.match(/width: min\(([\d.]+)px/)[1]);
const artLeft = Number(artCss.match(/left: ([\d.]+)px/)[1]);
const artRight = Number(artCss.match(/right: ([\d.]+)px/)[1]);
assert(Math.abs(popupWidth - artLeft - artRight - 380) < .001,
  'The full blunt matches the 380px media player width');
assert.equal(artLeft, artRight, 'Blunt has balanced margins for centering');
const sliderCss = section('  #vol-slider {', '  #vol-slider::-webkit');
assert.match(sliderCss, /left: calc\(10% - 2\.38px\)/);
assert.match(sliderCss, /width: calc\(90% \+ 2\.38px\)/);
for (const width of [403.8, 304]) {
  const nativeStart = width * .1 - 2.38 + 11.9;
  const cherryStart = 11.9 + (width - 23.8) * .1;
  assert(Math.abs(nativeStart - cherryStart) < .001, 'Native slider starts at the reserved stump edge');
}
assert.doesNotMatch(html, /class="vol-filter"/, 'Blunt has no filter');
assert.match(popupCss, /calc\(100vw - 16px\)/, 'Joint still fits narrow mobile viewports');
const paper = section('        <svg class="vol-joint"', '        <span class="vol-ember"');
assert.equal((paper.match(/M4 6 L196 6 Q200 6/g) || []).length, 2, 'Wrapper and clipping share a constant-girth cylinder');
assert.doesNotMatch(paper, /L198 10 L200 17/, 'Tip no longer narrows into the cherry');
assert.doesNotMatch(paper, /<ellipse/, 'No exposed oval remains behind the cherry at full volume');
assert.equal((paper.match(/M18 46 Q45 32 57 6 M74 46 Q101 32 113 6 M130 46 Q157 32 169 6/g) || []).length, 2,
  'Overlapping leaf seam spirals around the cylinder with a raised edge');
const char = section('        <svg class="vol-char"', '        <svg class="vol-joint"');
assert.match(char, /vol-char-specks/, 'Extinguished cherry includes mottled ash');
const charCss = section('  .vol-char {', '  .vol-joint {');
assert.match(charCss, /display: none/, 'Char is hidden while lit');
assert.match(charCss, /left: var\(--vol-progress, 100%\)/, 'Char replaces the cherry at the burn position');
assert.match(charCss, /width: 14px; height: var\(--vol-ember-height, 27\.46px\)/,
  'Char is only cherry-sized, not a full stump');
assert.match(html, /\.extinguished \.vol-char \{ display: block/,
  'Only zero volume shows the charred cherry');
assert.doesNotMatch(html, /\.extinguished \.vol-joint/, 'Brown bottom remains visible when extinguished');
assert.match(paper, /vol-leaf-grain/, 'Darker leaf includes fine grain');
assert.match(paper, /M22 31.*M182 19/, 'More raised leaf veins span the wrapper');
assert.match(section('  .vol-joint {', '  .vol-ember {'), /clip-path: polygon/,
  'Burn edge is irregular rather than a harsh straight cut');
assert.doesNotMatch(paper, /#49351e|#34271a|#c4ac70/, 'Wooden facets and dark gashes are removed');
assert.match(paper, /transform="translate\(0 \.6\)"/, 'Veins have a subtle raised-edge shadow');
assert.match(html, /\.extinguished \.vol-ember[^}]*\.vol-smoke \{ display: none/);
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
const ids = ['vol-btn', 'vol-popup', 'vol-slider', 'vol-joint-art', 'vol-smoke', 'vol-ashes', 'vol-wave1', 'vol-wave2', 'vol-x'];
const els = Object.fromEntries(ids.map(id => [id, element()]));
const smokeAnimations = [];
els['vol-smoke'].animate = (frames, options) => {
  const animation = { frames, options, cancel() { this.canceled = true; } };
  smokeAnimations.push(animation);
  return animation;
};
assert.match(section('  .vol-smoke {', '  .vol-smoke svg'), /height: 60px/, 'Smoke streaks are taller');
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
  mpAudio: player, mpVolumeNode: null, mpSystemVolume: 1,
  openWindows: {}, mediaPlayerDefaultPosition: () => ({ left: 300 })
};
vm.runInNewContext(section('/* ---------- system volume ---------- */', '\n// Handle messages from the Technochrome'), context);
const slider = els['vol-slider'], popup = els['vol-popup'], btn = els['vol-btn'];
assert.equal(popup.styles['--vol-ember-height'], '27.46px', 'Ember wraps the fat blunt');
assert(popup.classList.contains('fully-lit'), 'Full volume reveals the complete unburned wrapper');
btn.listeners.click();
assert.equal(popup.classList.contains('open'), true);
assert.equal(btn.attributes['aria-expanded'], 'true');
assert(Math.abs(parseFloat(popup.style.left) - 8.2) < .001);
slider.value = '35';
slider.listeners.input();
assert.equal(player.volume, 0.35);
assert(media.every(item => item.volume === 0.35));
assert.equal(context.window.getSystemVolume(), 0.35, 'New media can use the current system volume');
assert.equal(popup.styles['--vol-progress'], '41.5%');
assert(!popup.classList.contains('fully-lit'), 'Lower volume reveals the charred wrapper');
assert.equal(slider.attributes['aria-valuetext'], '35 percent');
assert(animations.length > 0 && animations.every(animation => animation.options.direction !== 'reverse'),
  'Lowering the volume makes ash fall');
assert(smokeAnimations[0].frames[0].transform.includes('skewX(14deg)'), 'Smoke reacts to a quick decrease');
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
assert.equal(animations.length, fallingCount, 'Raising volume never makes ash rise or creates new ash');
assert(smokeAnimations.at(-1).frames[0].transform.includes('skewX(-14deg)'), 'Smoke sways the other way when volume increases');
assert(smokeAnimations[0].canceled, 'New movement replaces the previous smoke sway');
assert(smokeAnimations.at(-1).frames[1].transform.includes('skewX(0deg)'), 'Smoke settles upright');
slider.value = '0';
slider.listeners.input();
assert.equal(player.volume, 0);
assert.equal(slider.attributes['aria-valuetext'], '0 percent, muted');
assert.equal(popup.styles['--vol-ember-height'], '27.46px');
assert.equal(popup.styles['--vol-progress'], '10%', 'Zero volume retains the last 10%');
assert(popup.classList.contains('extinguished'), 'Zero volume extinguishes cherry and smoke');
assert(animations.every(animation => parseFloat(animation.particle.style.left) >= 120),
  'Ash never consumes the reserved 10%');
reducedMotion = true;
const beforeReduced = animations.length;
const smokeBeforeReduced = smokeAnimations.length;
slider.value = '100';
slider.listeners.input();
assert.equal(player.volume, 1);
assert.equal(popup.styles['--vol-progress'], '100%');
assert(!popup.classList.contains('extinguished'), 'Raising volume relights the blunt');
assert.equal(animations.length, beforeReduced, 'Reduced motion disables falling ash');
assert.equal(smokeAnimations.length, smokeBeforeReduced, 'Reduced motion disables smoke sway');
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
  pointerType: 'touch', isPrimary: true, button: 0, pointerId: 7, clientX: 210,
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
context.window.innerWidth = 1280;
context.window.matchMedia = query => ({ matches: query.includes('reduced-motion') });
context.openWindows.mediaplayer = {
  el: { getBoundingClientRect: () => ({ left: 300, width: 380 }) }, minimized: false
};
windowHandlers.resize();
assert(Math.abs(parseFloat(popup.style.left) + popupWidth / 2 - 490) < .001,
  'Blunt centers beneath the actual media player position');
context.openWindows.mediaplayer.el.getBoundingClientRect = () => ({ left: 600, width: 380 });
windowHandlers.resize();
assert(Math.abs(parseFloat(popup.style.left) + popupWidth / 2 - 790) < .001,
  'Centering follows a moved player when the popup is positioned');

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

console.log('Taskbar volume, one-way ash fall, reactive smoke, popup, and pointer handling work.');
