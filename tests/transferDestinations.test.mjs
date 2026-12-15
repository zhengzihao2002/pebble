import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import { buildSync } from 'esbuild';

const source = buildSync({
  entryPoints: ['src/lib/transferDestinations.ts'], bundle: true, write: false,
  platform: 'node', format: 'cjs',
}).outputFiles[0].text;
const day = 24 * 60 * 60 * 1000;
const now = 500 * day;

function fixture(storage = new Map()) {
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports,
    window: { localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    } },
  });
  return { ...module.exports, storage };
}

test('rank destinations by direction, frequency and recency across reloads', () => {
  const { rememberTransferDestination: record, storage } = fixture();
  const eligible = new Set(['b', 'c']);
  for (let i = 0; i < 4; i++) record('owner', 'a', 'b', now - 10 * day);
  record('owner', 'a', 'c', now);
  record('owner', 'b', 'a', now);
  const { suggestTransferDestination: suggest } = fixture(storage);
  assert.equal(suggest('owner', 'a', eligible, now), 'b');
  for (let i = 0; i < 3; i++) record('owner', 'a', 'c', now + 240 * day);
  assert.equal(suggest('owner', 'a', eligible, now + 240 * day), 'c');
  assert.equal(suggest('owner', 'a', new Set(['b']), now + 240 * day), 'b');
  assert.equal(suggest('owner', 'b', new Set(['a', 'c']), now), 'a');
  assert.equal(suggest('another-user', 'a', eligible, now), undefined);
  const saved = JSON.parse([...storage.values()][0]);
  assert.equal(saved.find(route => route.from === 'a' && route.to === 'b').count, 4);
});

test('prefer a recent choice over a stale route even with many old transfers', () => {
  const f = fixture();
  for (let i = 0; i < 40; i++) f.rememberTransferDestination('owner', 'a', 'b', now - 400 * day);
  f.rememberTransferDestination('owner', 'a', 'c', now);
  assert.equal(f.suggestTransferDestination('owner', 'a', new Set(['b', 'c']), now), 'c');
});

test('missing or damaged history leaves the usual destination available', () => {
  const f = fixture(new Map([['pebble-transfer-routes:v1:owner', '{broken']]));
  f.rememberTransferDestination('owner', 'a', 'a', now);
  assert.equal(f.suggestTransferDestination('owner', 'a', new Set(['a', 'b']), now), undefined);
  f.rememberTransferDestination('owner', 'a', 'b', now);
  assert.equal(f.suggestTransferDestination('owner', 'a', new Set(['b']), now), 'b');
});
