import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import {
  hartRevision,
  installRideSchool,
  rideFiles,
  verifyRideFile,
} from '../scripts/apps/pgmaps/ride-school-loader.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const reader = resolve(process.env.PGMAPS_FIELD_READER || '.sources/field-update');
const hill = 'vendor/hart-ski-hill';
const view = join(repo, hill, 'src/game/rideView.ts');
const staged = rideFiles.every((file) => existsSync(join(reader, hill, file)));
const setup = 'Run scripts/apps/setup.sh for the pinned Hart simulator and Field tutorial';

test('a modified Hart module or license fails the setup and build checks', () => {
  for (const file of rideFiles)
    assert.throws(() => verifyRideFile(file, Buffer.from('changed')), /Hart ride source/);
});

test(
  'cached setup needs no downloader and rejects the wrong submodule revision',
  { skip: !staged && setup },
  () => {
    const stage = (ref) =>
      spawnSync(process.execPath, ['scripts/apps/pgmaps/stage-ride-school.js', reader, ref], {
        encoding: 'utf8',
        env: { ...process.env, PATH: '' },
      });
    const cached = stage(hartRevision);
    assert.equal(cached.status, 0, cached.stderr);
    const expired = stage('unexpected');
    assert.notEqual(expired.status, 0);
    assert.match(expired.stderr, /Check the Hart revision/);
  },
);

async function bundle(entry, target = repo) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    legalComments: 'eof',
    plugins: [
      {
        name: 'ride-school',
        setup(b) {
          installRideSchool(b, target, reader);
          // Only the tutorial is relevant here. Leave the 3D renderer and
          // other simulator imports outside the test bundle.
          b.onResolve({ filter: /^\.{1,2}\// }, ({ path }) => ({ path, external: true }));
        },
      },
    ],
  });
  return result.outputFiles[0].text;
}

test(
  'the real Field tips follow rest, movement and completed steps',
  { skip: !staged && setup },
  async () => {
    const code = await bundle('apppath-ride-school');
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
  },
);

test(
  'only the selected simulator receives the checked tutorial and reset hooks',
  {
    skip: !(staged && existsSync(view)) && setup,
  },
  async () => {
    const current = await bundle(view);
    assert.match(current, /Copyright \(c\) 2026 PGMaps contributors/);
    assert.match(current, /Set off/);
    assert.match(current, /initialRideGear\(container\)/);
    assert.match(current, /const part = mapWindow\(/);
    assert.match(
      current,
      /this\.stood = stoodFor\(this\.stood, dt, ride\.speed, ride\.grounded && ride\.down === 0 && !input\.brake\)/,
    );
    assert.match(current, /this\.schoolSteps\.tuck = false;\s+this\.stood = 0;/);
    assert.doesNotMatch(current, /SCHOOL_CONTENT/);
    const untouched = await bundle(view, resolve('.sources/store/pgmaps'));
    assert.doesNotMatch(untouched, /Set off|stoodFor\(|mapWindow\(|initialRideGear\(/);
    assert.match(untouched, /SCHOOL_CONTENT/);
  },
);
