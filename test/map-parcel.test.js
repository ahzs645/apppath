import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { browserParcelReads, installParcelReads } from '../scripts/apps/pgmaps/parcel-loader.js';

const zoning = 'useRead(!offline && expanded && key ? key : undefined, loadZones)';
const dates = "useRead('city', cityDates)";
const layers = 'useRead(selected, compareDates, 60000)';
const comparison = `${dates}
${layers}
{dates.status}
        ) : (
          <Text>City dates unavailable.</Text>
        )}`;

test('slow parcel lookups retain the online, expanded, selected and manual comparison guards', () => {
  assert.equal(browserParcelReads('ParcelZoning.tsx', zoning),
    'useRead(!offline && expanded && key ? key : undefined, loadZones, 60000)');
  assert.equal(browserParcelReads('ParcelComparison.tsx', comparison),
    "useRead('city', cityDates, 60000)\nuseRead(selected, compareDates, 150000)\n{dates.status}\n        ) : null}");
  assert.equal(browserParcelReads('controls.tsx', comparison), comparison);
});

test('changed upstream call sites and a missing loading/error status stop the adaptation', () => {
  for (const part of [dates, layers, '{dates.status}', 'City dates unavailable.'])
    assert.throws(() => browserParcelReads('ParcelComparison.tsx', comparison.replace(part, '')), /Check PGMaps/);
  assert.throws(() => browserParcelReads('ParcelZoning.tsx', zoning + zoning), /Check PGMaps/);
  assert.throws(() => browserParcelReads('ParcelZoning.tsx', zoning.replace('!offline && ', '')), /Check PGMaps/);
});

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile');
const path = name => join(root, 'src/tools', name + '.tsx');
test('the pinned Field review preserves the date choices, actions, drawings and unrelated timeouts', {
  skip: !existsSync(path('ParcelComparison')) && 'Run scripts/apps/setup.sh to check the pinned PGMaps source',
}, async () => {
  // Follow the lazy ParcelZoning -> ParcelReview -> ParcelComparison path.
  const { outputFiles } = await build({
    entryPoints: [path('ParcelZoning')], bundle: true, write: false, format: 'esm', charset: 'utf8',
    external: ['@/*', '@expo/*', 'react', 'react/*', 'react-native-svg', './controls', './parcelReads'],
    tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } },
    plugins: [{ name: 'parcel', setup(b) { installParcelReads(b, root); } }],
  });
  const code = outputFiles.map(f => f.text).join('\n');
  const reads = [...code.matchAll(/useRead\d*\(.+?, (\w+), ([\de]+)\)/g)];
  assert.deepEqual(Object.fromEntries(reads.map(([, name, timeout]) => [name, Number(timeout)])),
    { cityDates: 60000, compareDates: 150000, loadZones: 60000, checkParcel: 45000, datedRecords: 45000 });
  assert.doesNotMatch(code, /City dates unavailable/);
  for (const label of ['parcel-from', 'parcel-to', 'parcel-run-comparison', 'Parcel boundaries · ', 'Parcel overlaps'])
    assert(code.includes(label), label);
  const source = readFileSync(path('ParcelComparison'), 'utf8');
  const result = browserParcelReads('ParcelComparison.tsx', source);
  for (const line of source.split('\n').filter(s => /compare\(|onValueChange|\.status}|No earlier City/.test(s)))
    assert(result.includes(line), line);
});
