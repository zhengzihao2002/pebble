import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';

const source = buildSync({entryPoints:['src/lib/descriptionReplace.ts'],bundle:true,write:false,platform:'node',format:'esm'}).outputFiles[0].text;
const {replaceInDescription: run} = await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
const both = {scope: 'both', matchCase: false};

test('replaces in the title and the description, case-insensitively', () => {
  const r = run('Starbucks coffee\nmorning STARBUCKS run', 'starbucks', 'Cafe', both);
  assert.deepEqual(r, {kind: 'change', next: 'Cafe coffee\nmorning Cafe run', count: 2});
});

test('scope limits where it looks', () => {
  const stored = 'Uber ride\nUber to airport';
  assert.equal(run(stored, 'uber', 'Lyft', {scope: 'title', matchCase: false}).next, 'Lyft ride\nUber to airport');
  assert.equal(run(stored, 'uber', 'Lyft', {scope: 'description', matchCase: false}).next, 'Uber ride\nLyft to airport');
  assert.equal(run('Uber ride', 'uber', 'Lyft', {scope: 'description', matchCase: false}).kind, 'none');
});

test('match case', () => {
  assert.equal(run('Cafe cafe', 'cafe', 'X', {scope: 'both', matchCase: true}).next, 'Cafe X');
});

test('the search is literal text, never a pattern', () => {
  assert.equal(run('a.b (c) $5 a*b', '.', '-', both).next, 'a-b (c) $5 a*b');
  assert.equal(run('price $5', '$5', '$&$1', both).next, 'price $&$1');
  assert.equal(run('x (a|b) y', '(a|b)', 'AB', both).next, 'x AB y');
});

test('no match, empty search and equal results change nothing', () => {
  assert.equal(run('Rent', 'coffee', 'x', both).kind, 'none');
  assert.equal(run('Rent', '', 'x', both).kind, 'none');
  assert.equal(run('Rent', 'rent', 'Rent', {scope: 'both', matchCase: true}).kind, 'none');
});

test('removing text (empty replacement) works', () => {
  assert.equal(run('Coffee - draft\nnotes draft', ' draft', '', both).next, 'Coffee -\nnotes');
});

test('a replacement with a line break cannot move title text into the description', () => {
  const r = run('Lunch', 'Lunch', 'Big\nLunch', both);
  assert.equal(r.next, 'Big Lunch');
});

test('a replacement that empties the title is skipped, not applied', () => {
  assert.equal(run('Coffee\nbeans', 'coffee', '', both).kind, 'emptyTitle');
  assert.equal(run('Coffee', 'coffee', '', both).kind, 'emptyTitle');
  // Emptying only the description is fine.
  assert.equal(run('Coffee\nbeans', 'beans', '', {scope: 'description', matchCase: false}).next, 'Coffee');
});

test('a result longer than a transaction may store is skipped', () => {
  assert.equal(run('a\n' + 'x'.repeat(4100), 'x', 'yy', both).kind, 'tooLong');
});

test('limits on the inputs', () => {
  assert.equal(run('abc', 'a'.repeat(201), 'x', both).kind, 'none');
  assert.equal(run('abc', 'a', 'x'.repeat(201), both).kind, 'none');
  assert.equal(run('abc', 'a\0', 'x', both).kind, 'none');
});
