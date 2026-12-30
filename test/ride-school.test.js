import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { installRide } from '../scripts/apps/pgmaps/ride-loader.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const game = join(repo, 'vendor/hart-ski-hill/src/game');
const view = join(game, 'rideView.ts');
const school = join(game, 'rideSchool.ts');
const setup = {
  skip: ![view, school].every(existsSync) && 'Run scripts/apps/setup.sh for the pinned Hart simulator',
};

async function bundle(entry, target = repo) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    legalComments: 'eof',
    plugins: [
      {
        name: 'ride',
        setup(b) {
          installRide(b, target);
          // Only the tutorial is relevant here. Leave the 3D renderer and
          // other simulator imports outside the test bundle.
          b.onResolve({ filter: /^\.{1,2}\// }, ({ path }) => ({ path, external: true }));
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

test('the real Field tips follow rest, movement and completed steps', setup, async () => {
  const code = await bundle(school);
  const { stoodFor, schoolTip } = await import(
    'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
  );
  const done = { steer: false, jump: false, tuck: false };
  const ready = stoodFor(1.4, 0.1, 0, true);
  assert.equal(schoolTip(done, 1.49).title, 'Steer');
  assert.equal(schoolTip(done, ready).title, 'Set off');
  assert.equal(schoolTip(done, ready).touch, 'hold your thumb up to push');
  assert.equal(stoodFor(ready, 0.05, 0.35, true), 0);
  assert.equal(stoodFor(ready, 0.05, 0, false), 0);
  assert.equal(schoolTip({ ...done, tuck: true }, ready).title, 'Steer');
  assert.equal(schoolTip({ ...done, steer: true }, 0).title, 'Jump');
  assert.equal(schoolTip({ ...done, steer: true, jump: true }, 0).title, 'Tuck');
});

test('only the selected simulator starts on the chosen gear and keeps a quick Switch', setup, async () => {
  const current = await bundle(view);
  assert.match(current, /initialRideGear\(container\)/);
  assert.match(current, /this\.controls\.press\(action, phase, (undefined|void 0), switching\)/);
  // Hart draws its own tutorial and a window of its map.
  assert.match(current, /schoolTip\(/);
  assert.match(current, /stoodFor\(/);
  assert.match(current, /mapWindow\(/);
  const untouched = await bundle(view, repo + '-other');
  assert.doesNotMatch(untouched, /initialRideGear\(|switching\)/);
  assert.match(untouched, /schoolTip\(/);
});
