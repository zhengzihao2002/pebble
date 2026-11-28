import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const source = buildSync({entryPoints:['src/lib/ambientPalettes.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text;
const lib = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const HEX = /^#[0-9a-f]{6}$/;

test('every preset is a complete look and is recognised only when exactly applied', () => {
  const routes = ['default', 'orbit', 'weave', 'sweep'];
  for (const id of lib.AMBIENT_PRESET_IDS) {
    const preset = lib.AMBIENT_PRESETS[id];
    assert.ok(Number.isInteger(preset.count) && preset.count >= 1 && preset.count <= 6, id);
    assert.ok(routes.includes(preset.route), id);
    assert.ok(preset.speed >= 0.25 && preset.speed <= 3, id);
    assert.ok(preset.frost >= 0 && preset.frost <= 100, id);
    assert.equal(preset.colours.length, 6, id);
    assert.ok(preset.colours.every(c => HEX.test(c)), id);
    assert.equal(new Set(preset.colours).size, 6, id);
    const applied = { route: preset.route, speed: preset.speed, frost: preset.frost, count: preset.count, colours: [...preset.colours] };
    assert.equal(lib.matchingPreset(applied), id);
    // Changing any one part of the look makes it no longer that preset.
    assert.equal(lib.matchingPreset({ ...applied, count: preset.count === 6 ? 5 : preset.count + 1 }), null, 'count');
    assert.equal(lib.matchingPreset({ ...applied, speed: preset.speed + 0.25 }), null, 'speed');
    assert.equal(lib.matchingPreset({ ...applied, frost: preset.frost + 5 }), null, 'frost');
    assert.equal(lib.matchingPreset({ ...applied, route: routes.find(r => r !== preset.route) }), null, 'route');
    assert.equal(lib.matchingPreset({ ...applied, colours: ['#000000', ...preset.colours.slice(1)] }), null, 'colours');
  }
  assert.equal(lib.matchingPreset({ ...lib.AMBIENT_THEME_LOOK, colours: [null, null, null, null, null, null] }), null);
});

test('the theme and match looks are fixed and valid; hasLook compares all four parts', () => {
  for (const look of [lib.AMBIENT_THEME_LOOK, lib.AMBIENT_MATCH_LOOK]) {
    assert.ok(look.count >= 1 && look.count <= 6 && look.speed > 0 && look.frost >= 0 && look.frost <= 100);
  }
  assert.deepEqual(lib.AMBIENT_THEME_LOOK, { route: 'default', speed: 1, frost: 50, count: 3 }, 'the original look');
  assert.equal(lib.hasLook(lib.AMBIENT_THEME_LOOK, lib.AMBIENT_THEME_LOOK), true);
  assert.equal(lib.hasLook({ ...lib.AMBIENT_THEME_LOOK, frost: 55 }, lib.AMBIENT_THEME_LOOK), false);
  assert.equal(lib.hasLook(lib.AMBIENT_MATCH_LOOK, lib.AMBIENT_THEME_LOOK), false);
});

test('hex and hsl convert both ways', () => {
  for (const hex of ['#1f5a45', '#ff0000', '#00ff00', '#0000ff', '#808080', '#f2884b']) {
    const [h, s, l] = lib.hexToHsl(hex);
    const back = lib.hslToHex(h, s, l);
    const diff = [1, 3, 5].map(i => Math.abs(parseInt(hex.slice(i, i + 2), 16) - parseInt(back.slice(i, i + 2), 16)));
    assert.ok(Math.max(...diff) <= 1, `${hex} -> ${back}`);
  }
});

test('harmony builds six valid colours, starting near the chosen one', () => {
  for (const harmony of lib.AMBIENT_HARMONIES) {
    for (const base of ['#1f5a45', '#e8556d', '#2f8fd8', '#f5d300', '#808080', '#ffffff', '#000000']) {
      const set = lib.harmonyColours(base, harmony);
      assert.equal(set.length, 6);
      assert.ok(set.every(c => HEX.test(c)), `${base} ${harmony} ${set}`);
    }
  }
  const [h0] = lib.hexToHsl('#2f8fd8');
  const [h1] = lib.hexToHsl(lib.harmonyColours('#2f8fd8', 'analogous')[0]);
  assert.ok(Math.abs(h0 - h1) < 4);
});

test('harmony styles differ, and black/white/grey stay calm', () => {
  const a = lib.harmonyColours('#2f8fd8', 'analogous'), c = lib.harmonyColours('#2f8fd8', 'complementary');
  assert.notDeepEqual(a, c);
  const [, sat] = lib.hexToHsl(lib.harmonyColours('#808080', 'triad')[1]);
  assert.ok(sat < 0.1, 'a grey base does not invent colour');
  for (const base of ['#ffffff', '#000000']) {
    for (const colour of lib.harmonyColours(base, 'triad')) {
      const [, , l] = lib.hexToHsl(colour);
      assert.ok(l > 0.3 && l < 0.75, `${base} -> ${colour}`);
    }
  }
});

test('a bad base falls back to a preset; random bases are valid', () => {
  assert.deepEqual(lib.harmonyColours('nope', 'triad'), [...lib.AMBIENT_PRESETS.aurora.colours]);
  for (let i = 0; i < 50; i++) assert.ok(HEX.test(lib.randomBase()));
});
