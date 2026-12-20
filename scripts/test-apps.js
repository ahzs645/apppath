// Opt-in. Dependencies and test execution stay inside the pinned upstream checkouts.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { sync, checkout } from './sources.js';

const run = (cwd, command, ...args) => execFileSync(command, args, { cwd, stdio: 'inherit' });
const target = process.argv[2] || 'all';
const setupOnly = process.argv.includes('--setup-only');
if (!['tcger', 'pgmaps', 'all'].includes(target)) throw Error('Choose tcger, pgmaps or all.');
if (target !== 'pgmaps') {
  sync('tcger');
  const { cwd } = checkout('tcger');
  const pnpm = (...args) => run(cwd, 'pnpm', ...args);
  pnpm(
    'install',
    '--filter',
    '@tcg/web...',
    '--filter',
    '@tcg/mobile...',
    '--filter',
    '@tcg/client-ui...',
    '--filter',
    '.',
    '--frozen-lockfile',
  );
  pnpm('--filter', '@tcg/api-types', 'run', 'build');
  if (!setupOnly) {
    pnpm('--filter', '@tcg/client-runtime', 'run', 'test');
    pnpm('--filter', '@tcg/web', 'run', 'test:operations');
  }
}
if (target !== 'tcger') {
  sync('pgmaps');
  const { cwd, git } = checkout('pgmaps');
  const mobile = cwd + '/apps/mobile';
  if (!existsSync(mobile + '/node_modules/.bin/vitest'))
    run(mobile, 'npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund');
  if (!setupOnly || process.argv.includes('--pages')) {
    // Only the geographical fixtures needed for these tests, pinned by PGMaps' own gitlink.
    const path = 'vendor/bcdatamapper';
    const pin = git('rev-parse', 'HEAD:' + path);
    const url = git('config', '--file', '.gitmodules', '--get', 'submodule.' + path + '.url');
    if (url !== 'https://github.com/ahzs645/bcdatamapper.git')
      throw Error('Review the updated geography source.');
    if (!existsSync(cwd + '/' + path + '/.git')) {
      git('clone', '--depth=1', '--no-checkout', '--filter=blob:none', url, path);
      git(
        '-C',
        path,
        'sparse-checkout',
        'set',
        '--no-cone',
        '/datascrapers/climate/climatedata-ca/bc-climate/*.mjs',
        '/datascrapers/bc/boundaries/output/',
        '/datascrapers/citypg/output-boundaries/CityPG/',
        '/datascrapers/walkability/output/*.geojson',
        '/datascrapers/census/output/*.json',
      );
      git('-C', path, 'fetch', '--depth=1', 'origin', pin);
      git('-C', path, 'checkout', '--detach', pin);
      git('submodule', 'init', path);
    }
    if (
      git('-C', path, 'remote', 'get-url', 'origin') !== url ||
      git('-C', path, 'rev-parse', 'HEAD') !== pin ||
      git('-C', path, 'status', '--porcelain')
    )
      throw Error('Check the PGMaps geography submodule before running upstream tests.');
    if (process.argv.includes('--pages')) {
      git(
        '-C',
        path,
        'sparse-checkout',
        'add',
        '/datascrapers/transit/output/prince_george_gtfs_routes.geojson',
        '/datascrapers/transit/source/bc_transit_pg_stops.geojson',
        '/datascrapers/citypg/output/transit_bus_stops.geojson',
        '/datascrapers/transit/output/prince_george_gtfs_summary.json',
      );
    }
  }
  if (!setupOnly) {
    const tests = readdirSync(mobile + '/test').filter((f) =>
      /^(map.*|navigation|activity)\.test\.ts$/.test(f),
    );
    run(mobile, 'npm', 'test', '--', ...tests.map((t) => 'test/' + t), '--maxWorkers=2');
  }
}
