const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

for (const app of ['echo-trail', 'rld']) {
  const html = fs.readFileSync(__dirname + '/apps/' + app + '/index.html', 'utf8');
  const extract = name => {
    const start = html.indexOf('  function ' + name + '(');
    return html.slice(start, html.indexOf('\n  function ', start + 1));
  };
  const paramsStart = html.indexOf('  const EFFECT_PARAMS =');
  const paramsEnd = html.indexOf('\n  // Palette and Strength', paramsStart);
  for (const enabled of [false, true]) {
    for (const chance of [0, 0.5, 0.99]) {
      const controls = {}, active = {};
      const protectedIds = ['moire-rodeo', 'moire-rodeo-h', 'moire-rodeo-v',
        'splat-density', 'splat-dot-size', 'splat-rot-h', 'splat-rot-v', 'splat-zoom', 'splat-move-x', 'splat-move-y', 'echo-amount'];
      protectedIds.forEach((id, index) => {
        controls[id] = { value: String(20 + index) };
        active[id] = enabled;
      });
      active['moire-amount'] = enabled;
      const state = {
        Math: Object.assign(Object.create(Math), { random: () => chance }),
        $: id => controls[id] ||= { value: '0' },
        rowActive: id => !!active[id],
        setRowActive: (id, value) => { active[id] = value; },
        randomizeScreenTear() {}, syncSelectedTextLayerFromControls() {},
        updateAllSpans() {}, updateRandomizeButtonGradient() {}, scheduleRender() {}
      };
      vm.createContext(state);
      vm.runInContext([html.slice(paramsStart, paramsEnd),
        app === 'rld' ? extract('syncEchoAngle') : '',
        extract('syncParentOff'), extract('randomize')].join('\n'), state);
      state.randomize();
      protectedIds.forEach((id, index) => {
        assert.equal(controls[id].value, String(20 + index), app + ': preserves ' + id + ' value');
        assert.equal(active[id], enabled, app + ': preserves ' + id + ' toggle');
      });
      if (enabled) assert.equal(active['moire-amount'], true, app + ': keeps manually enabled Rodeo parent active');
      assert.notEqual(controls['grain-intensity'].value, '0', app + ': still randomizes other effects');
    }
  }
}
console.log('Randomize preserves manual-only Rodeo, Point Cloud and Foreground Blur in both apps.');
