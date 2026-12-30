import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import projects from './pgmaps-projects.js';
import { selectorFor } from './pgmaps-playback.js';

// Exercise the actual fetch dispatch in the private, standalone srcdoc.
// Never request or retain a boundary in the unit suite.
const player = readFileSync(new URL('../player.js', import.meta.url), 'utf8');
const start = player.indexOf('    function bctsBoundary(');
const end = player.indexOf("    if(mode==='stateui')", start);
assert(start > 0 && end > start);
const install = compileFunction(player.slice(start, end), [
  'window', 'fetchRemote', 'maps', 'parent', 'base', 'terrain', 'route',
]);
function phone(origin = 'http://127.0.0.1:4832', maps = true) {
  const window = { origin };
  const remote = (url, options) => ({ url, options });
  install(window, remote, maps, { hasAsset: () => false }, 'https://apppath.invalid/', 'https://example.org/', 'project-bcts-operating-areas-lidar');
  return window.fetch;
}

const root = 'https://maps.gov.bc.ca/arcgis/rest/services/whse/bcgw_pub_whse_';
const operating = root + 'forest_tenure/MapServer/24/query';
const business = root + 'admin_boundaries/MapServer/15/query';
const ids = operating + '?where=1%3D1&outFields=BCTS_OA_SYSID&outSR=4326&maxAllowableOffset=0.001&geometryPrecision=4&f=json&returnIdsOnly=true';
const other = ids.replace(operating, business).replace('BCTS_OA_SYSID', 'BUSINESS_AREA_DIVISION_CODE').replace('0.001', '0.002');
const part = url => url.replace('json&returnIdsOnly=true', 'geojson&objectIds=10%2C15%2C17');
const outline = operating + '?where=BCTS_OA_SYSID%3D123&outFields=BCTS_OA_SYSID&outSR=4326&geometryPrecision=6&f=geojson';

test('loopback sends the origin alone to the two live BCTS layer queries and preserves cancellation', async () => {
  for (const origin of ['http://127.0.0.1:4832', 'http://localhost:8080', 'http://[::1]:8800']) {
    const fetch = phone(origin);
    const controller = new AbortController();
    const init = { signal: controller.signal };
    for (const url of [ids, other, part(ids), part(other), outline]) {
      const result = await fetch(url, init);
      assert.equal(result.url, url);
      assert.deepEqual(result.options, {
        signal: init.signal, mode: 'cors', credentials: 'omit', redirect: 'error', referrer: origin + '/', referrerPolicy: 'origin',
      });
      assert.equal(result.options.signal, init.signal);
      assert.deepEqual(Object.keys(init), ['signal']);
    }
    controller.abort();
    assert((await fetch(ids, init)).options.signal.aborted);
  }
});

test('opaque origins, unrelated layers, custom requests and non-map apps retain the preview policy', async () => {
  const fetch = phone();
  const init = { signal: new AbortController().signal };
  for (const origin of ['null', 'file://', 'https://example.org', 'https://localhost.example.org', 'http://127.0.0.1.example.org']) {
    assert.equal((await phone(origin)(ids, init)).options, init);
  }
  for (const url of [
    new Request(ids), ids.replace('https:', 'http:'), ids.replace('maps.gov.bc.ca', 'maps.gov.bc.ca.test'),
    ids.replace('maps.gov.bc.ca', 'a@maps.gov.bc.ca'), ids.replace('/24/', '/25/'),
    ids.replace(operating, business), ids.replace('BCTS_OA_SYSID', '*'), ids + '&extra=1', ids + '#secret',
    part(ids) + '%2Cbad', outline.replace('123', 'name'), 'https://pgmaps.ahmadjalil.com/data/bc/lidar/bcts_operating_area_lidar.json',
  ]) {
    const result = await fetch(url, init);
    assert.equal(result.url, url);
    assert.equal(result.options, init);
  }
  for (const options of [undefined, {}, { ...init, method: 'POST' }, { ...init, referrerPolicy: 'no-referrer' }, { ...init, headers: {} }]) {
    assert.equal((await fetch(ids, options)).options, options);
  }
  assert.equal((await phone('http://localhost', false)(ids, init)).status, 403);
});

test('the atlas walk records the selected income button and its expanded state, including the current value', async () => {
  let run;
  projects((key, page, group, marker, action) => {
    if (key === 'research-atlas') run = action;
  });
  const pill = 'Household income, $115,000, Household income colour scale from $45,000 to $145,000';
  const labels = ['Expand ' + pill, 'Collapse ' + pill];
  const steps = [];
  const token = node => selectorFor(node, node);
  await run({
    p: {
      getByRole(role, { name }) {
        assert.equal(role, 'button');
        const label = labels.find(value => name.test(value));
        assert(label);
        return { evaluate: fn => fn({ getAttribute: key => key === 'aria-label' ? label : null }) };
      },
    },
    gone() {},
    body: () => 'DA 59530018',
    loc: () => ({ innerText: () => 'DA 59530018' }),
    async tap(node) { steps.push(await token(node)); },
    async capture(id, title, node, options) {
      if (options?.check) await options.check();
      if (id === 'atlas-income' || id === 'atlas-zoom') steps.push(await token(node));
    },
  });
  assert.deepEqual(steps.slice(-4), ['!' + labels[0], '!' + labels[1], '+', '!' + labels[1]]);
});
