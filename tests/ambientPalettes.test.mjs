import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const source = buildSync({entryPoints:['src/lib/ambientPalettes.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text;
const lib = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const HEX = /^#[0-9a-f]{6}$/;

test('every preset has six valid, distinct colours and is recognised', () => {
  for (const id of lib.AMBIENT_PRESET_IDS) {
    const { count, colours } = lib.AMBIENT_PRESETS[id];
    assert.ok(Number.isInteger(count) && count >= 1 && count <= 6, id);
    assert.equal(colours.length, 6, id);
    assert.ok(colours.every(c => HEX.test(c)), id);
    assert.equal(new Set(colours).size, 6, id);
    assert.equal(lib.matchingPreset(count, colours), id);
    assert.equal(lib.matchingPreset(count === 6 ? 5 : count + 1, colours), null, 'a different ball count is no longer the preset');
  }
  assert.equal(lib.matchingPreset(3, [null, null, null, null, null, null]), null);
  assert.equal(lib.matchingPreset(4, ['#000000', ...lib.AMBIENT_PRESETS.aurora.colours.slice(1)]), null);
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
