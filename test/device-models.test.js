import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { has, lock, lockOf, used } from '../scripts/apps/devices/site.js';
import { screens } from '../scripts/apps/tv/screens.js';
import { buttonsOf, devices } from '../scripts/apps/views/devices.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const models = read('../scripts/apps/devices/models.json');
const watches = Object.keys(screens).filter((id) => id.startsWith('watch-'));
// A fresh copy of AppPath has an empty vendor/devicer until somebody asks for it.
const needs = { skip: !has() && 'git submodule update --init vendor/devicer' };

test('every iPhone and watch has a 3D model', () => {
  assert.deepEqual(Object.keys(models).sort(), [...Object.keys(devices), ...watches].sort());
  assert.deepEqual(
    Object.keys(lock),
    used().map((id) => id + '.glb'),
  );
});

test('the locked models are those of vendor/devicer', needs, () => {
  assert.deepEqual(lock, lockOf(), 'Run: npm run lock:devices');
});

test('the app fits the screen of its model', needs, () => {
  const rows = new Map(read('../vendor/devicer/catalog.json').devices.map((row) => [row.id, row]));
  const fits = (id, size, screen, scale = size[0] / screen.width) => {
    // Within half a millimetre, which the black border round the glass hides.
    const over = Math.abs(size[1] / scale - screen.height);
    assert.ok(over < 0.5, `${id} is ${over.toFixed(2)} mm off`);
    return scale;
  };
  for (const [id, model] of Object.entries(models)) {
    const { screens: glass, buttons } = rows.get(model);
    const { size, screens: two } = devices[id] ?? screens[id];
    const scale = fits(id, two?.inner.size ?? size, glass.main);
    if (two) fits(id, two.cover.size, glass.cover, scale);
    if (devices[id])
      assert.deepEqual(
        buttons.map(({ name }) => name),
        buttonsOf(id),
        id,
      );
  }
});
