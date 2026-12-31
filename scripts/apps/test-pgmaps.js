// Exercise direct links and stateful screens in real PGMaps, and capture the guide images.
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { observeMaps, settleMaps } from './pgmaps/map-ready.js';
import { marker } from './pgmaps/markers.js';
import { checkLibraryDesk, clearLibraryDesk } from './pgmaps/test-library-desk.js';
import fieldData from './pgmaps/field-data.cjs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
const pages = JSON.parse(readFileSync('scripts/apps/pgmaps/pages.json', 'utf8'));
const maps = JSON.parse(readFileSync('scripts/apps/pgmaps/catalogue.json', 'utf8'));
const projects = JSON.parse(readFileSync('scripts/apps/pgmaps/projects.json', 'utf8'));
const out = process.env.PGMAPS_CAPTURE_DIR || 'dist/pgmaps-views';
mkdirSync(out, { recursive: true });
const root = new URL('lab/pgmaps-uikit/', process.env.PAGES_URL || 'http://127.0.0.1:4677/');
const auditScale=Number(process.env.PGMAPS_TEST_SCALE||1);
assert(Number.isFinite(auditScale)&&auditScale>=1&&auditScale<=6);
// "Now" in Ski Hills derives light and snow colour from the sun. To compare
// a capture, match the camera's UTC timestamp while leaving animation frames,
// network delays and the deployed app's clock untouched.
const captureTime = process.env.PGMAPS_CAPTURE_TIME;
if (captureTime) {
  assert(process.env.PGMAPS_CAPTURE_DIR, 'A reference time is only for screenshot comparisons');
  assert(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(captureTime) &&
    Number.isFinite(Date.parse(captureTime)), 'Provide the capture time in UTC, including seconds');
}
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader','--mute-audio'],
  ...(process.env.LAB_PROXY
    ? { proxy: { server: process.env.LAB_PROXY, bypass: 'localhost,127.0.0.1' } }
    : {}),
});
const deviceScaleFactor = Number(process.env.PGMAPS_CAPTURE_SCALE || 1);
assert([1, 2, 3].includes(deviceScaleFactor), 'Capture at 1×, 2× or 3×');
const context = await browser.newContext({
  viewport: { width: 402, height: 874 }, hasTouch: true, deviceScaleFactor,
});
const privateHubs=fieldData.snapshot();
if(privateHubs)await context.route(fieldData.url,r=>r.fulfill({json:privateHubs,headers:{'Access-Control-Allow-Origin':'*'}}));
context.setDefaultTimeout((process.env.PGMAPS_AUDIT ? 45000 : 15000)*auditScale);
let key, p, visits = 0;
const errors = [];
// Reclaim the WASM heaps and WebGL workers retained by a long navigation
// history. A crashed renderer should fail that view alone.
async function newPage(){
await p?.close().catch(()=>{});
p=await context.newPage();
if (captureTime) await p.clock.setFixedTime(new Date(captureTime));
visits=0;
await observeMaps(p);
p.on('pageerror', (e) => {
  console.error(key, e.message);
  errors.push([key, e.message]);
});
p.on('dialog', async (d) => {
  errors.push([key, d.message()]);
  await d.dismiss();
});
p.on('response', (r) => {
  if (r.status() >= 400 && r.url().startsWith(root.origin + '/')) errors.push([key, r.status(), r.url()]);
});
p.on('crash',()=>{visits=Infinity;});
}
const testId = (id) => p.getByTestId(id).first();
const text = (name) => p.getByText(name, { exact: true }).last();
const inside = () => p.getByRole('dialog').last();
const label = (name) => p.getByLabel(name, { exact: true }).last();
async function visit(id, title, route) {
  key = id;
  if(id==='open-cloudburst')await (await import('./pgmaps/test-terrain.js')).installTerrain(p);
  const ride = id.startsWith('ski-last-spike');
  const directCampus = ['unbc-paths', 'unbc-sport-centre', 'unbc-library-desk'].includes(id);
  const destination = new URL('?page=' + encodeURIComponent(route), root);
  // Gallery captures should match the first frame of the named-run
  // shortcut. test-ride.js covers selecting the run and equipment by hand.
  if (ride || directCampus) destination.searchParams.set('ap-view', id);
  await p.goto(destination.href, {
    waitUntil: 'domcontentloaded',
    timeout: 45000*auditScale,
  });
  await p.waitForFunction(() => window.appPathUIKit?.name === 'UIKitWeb', null, { timeout: 45000*auditScale });
  const expected = marker[route];
  if (ride || directCampus) {
    const status = await p.waitForFunction(() => {
      const state = document.documentElement.dataset.shortcut;
      if (state === 'manual' || state === 'ready') return state;
    }, null, { polling: 350, timeout: ride ? 415000 : 275000 });
    assert.equal(await status.jsonValue(), 'ready', id + ' failed to open');
  } else if (route.startsWith('project-')) {
    // A match in the catalogue alone does not count. Inline iOS navigation
    // exposes a Close icon. The older stacked host used a visible Done label.
    await p.waitForFunction(
      (title) => {
        const copy = document.body.innerText;
        return (
          !document.querySelector('[data-testid="result-0"]') &&
          copy.includes(title) &&
          (document.querySelector('[data-testid="story-mode"]') ||
            ((document.querySelector('[data-ios-navigation] [aria-label="Close"]') ||
              copy.includes('Done')) && copy.length > 210))
        );
      },
      title,
      { timeout: 50000*auditScale },
    );
    if (route === 'project-flight-paths') await text('Flat map').waitFor();
    if (route === 'project-iea-data-centres' && !privateHubs) {
      await p.waitForFunction(() => document.body.innerText.includes('Choose snapshot') ||
        /\d+ hub records/.test(document.body.innerText), null, {timeout:50000*auditScale});
    }
    // The reader appears before the gridded climate values arrive.
    if (route.startsWith('project-bc-climate-')) {
      await text('Legend').waitFor({ timeout: 60000*auditScale });
      await p.waitForTimeout(1500);
    }
    await p.waitForTimeout(800);
  } else if (route.startsWith('online-')) {
    const frame = p.frameLocator('iframe[title="PGMaps online workspace"]');
    await frame.locator('body').waitFor({ timeout: 30000 });

    const destination = p.frames().find((f) => f.url().startsWith('https://pgmaps.ahmadjalil.com/dev/'));
    assert(destination);
    assert.equal(
      new URL(destination.url()).pathname,
      {
        'online-planner': '/dev/outdoors/',
        'online-tools': '/dev/',
        'online-forestry': '/dev/forestry/',
        'online-road': '/dev/forestry/road-design/',
        'online-blocks': '/dev/forestry/block-planning/',
      }[route],
    );
    await destination.waitForFunction(() => document.body.innerText.trim().length > 50, null, {
      timeout: 20000,
    });
    await p.waitForTimeout(3000);
    const workspace = await destination.locator('body').innerText();
    assert.doesNotMatch(workspace, /Page not found|Application error/i);
    if (root.hostname === 'projects.ahmadjalil.com') {
      assert.doesNotMatch(workspace, /could not read the (locally )?saved/i);
    }
  } else if (expected)
    await (expected.startsWith('@') ? testId(expected.slice(1)) : text(expected)).waitFor();
  else
    await p.waitForFunction(
      (title) =>
        [...document.querySelectorAll('[aria-label]')].some(
          (el) => el.ariaLabel?.startsWith(title + '. ') && !/loading/i.test(el.ariaLabel),
        ),
      title,
      { timeout: 45000 },
    );
  if (route === 'explore')
    await p
      .getByLabel(/Explorer\. .*results/)
      .first()
      .waitFor();
  if (route === 'table') await inside().getByText('Name', { exact: true }).first().waitFor();
  if (id==='open-cloudburst') {
    await p.waitForFunction(()=>/[\d,.]+\s+m\s+–\s+[\d,.]+\s+m\b/.test(document.body.innerText)||
      document.body.innerText.includes('Could not load terrain'),null,{timeout:145000});
    assert.doesNotMatch(await p.locator('body').innerText(),/Could not load terrain/);
    const progress=p.locator('[data-ios-progress=linear]').first();
    await progress.waitFor();
    assert.equal(await progress.getAttribute('aria-valuenow'),'0');
    const owner=p.locator('iframe[data-widget=TerrainDOM]');
    assert(await owner.evaluate(el=>el.sandbox.contains('allow-scripts')&&
      el.contentDocument.querySelector('canvas[data-cloud-terrain]')?.width>0));
  }
  const credits = () => p.locator('dialog.pg-credits[open]').getByRole('link',{name:'OpenStreetMap',exact:true}).waitFor();
  if (id === 'map-credits') {
    await label('Map information').click();
    await credits();
  } else if (directCampus) {
    if (id === 'unbc-library-desk') {
      await testId('indoor-legend').waitFor();
      await p.waitForFunction(() => window.previewFloor()?.rooms > 0, null, { polling: 350 });
    } else if (id === 'unbc-paths') {
      await label('Floor, Campus').waitFor();
      await testId('indoor-paths').waitFor({ state: 'hidden' });
      await p.waitForFunction(() => {
        const campus = window.previewCampus();
        return campus?.painted && campus.paths === 'visible' && campus.targets === 'visible';
      }, null, { polling: 350 });
    } else {
      await label('Floor, Main').waitFor();
      await p.waitForFunction(() => window.previewFloor()?.rooms > 0, null, { polling: 350 });
    }
  } else if (id === 'open-unbc') {
    // The basemap can reach idle before the campus drawing arrives.
    await testId('indoor-legend').waitFor();
    await label('Floor, Campus').waitFor();
    await p.waitForFunction(() => {
      if (/Opening (UNBC|floor)/.test(document.body.innerText)) return false;
      const campus = window.previewCampus();
      return campus?.painted > 0;
    }, null, { polling: 350, timeout: 60000 * auditScale });
  } else if (id.startsWith('unbc-')) {
    // The first floor label can arrive while the campus controls are
    // switching rows to make room for the indoor renderer and its legend.
    await p.locator('iframe[data-widget="IndoorDOM"]').first().waitFor();
    await testId('indoor-legend').waitFor();
    await p.waitForFunction(() => !/Opening (UNBC|floor)/.test(document.body.innerText));
    if (['unbc-info', 'unbc-sources', 'unbc-credits'].includes(id)) {
      await label('Map information').click();
      await testId('indoor-make-default').waitFor();
      if (id !== 'unbc-info') {
        const button = testId('indoor-basemap-credits');
        await button.evaluate((el) => el.scrollIntoView({block:'center'}));
        await text('Basemap credits').waitFor();
        if (id === 'unbc-credits') {
          await button.click();
          await credits();
        }
      }
    } else if (id === 'unbc-flat') {
      await testId('indoor-floor').click();
      await testId('indoor-floor-1').click();
      await label('Floor, Floor 1').waitFor();
      await p.waitForFunction(() => !/Opening (UNBC|floor)/.test(document.body.innerText));
      await label('Show in 2D').click();
      await label('Show in 3D').waitFor();
    } else if (['unbc-floor-picker', 'unbc-outdoors', 'unbc-floor-2'].includes(id)) {
      await testId('indoor-floor').click();
      await testId('indoor-floor-campus').waitFor();
      const campus = id !== 'unbc-floor-2';
      await testId(campus ? 'indoor-floor-campus' : 'indoor-floor-2').click();
      await label(campus ? 'Floor, Campus' : 'Floor, Floor 2').waitFor();
      await p.waitForFunction(() => !/Opening (UNBC|floor)/.test(document.body.innerText));
      // A floor must show its rooms and labels, not only its name.
      if (!campus)
        await p.waitForFunction(() => {
          const floor = window.previewFloor();
          return floor?.volumes === 'visible' && floor.rooms > 0 && floor.labels > 0;
        }, null, { polling: 350, timeout: 60000 * auditScale });
      if (id === 'unbc-floor-picker') {
        await testId('indoor-floor-campus').waitFor({state:'hidden'});
        await testId('indoor-floor').click();
        await testId('indoor-floor-campus').waitFor();
        await text('Main building').waitFor();
      }
    } else if (id === 'unbc-search') {
      await label('Find a place').click();
      await text('Suggested places').waitFor();
    } else {
      await label('Directions').click();
      await testId('indoor-example-0').waitFor();
      if (['unbc-from', 'unbc-to', 'unbc-entrances'].includes(id)) {
        await testId('indoor-' + id.slice(5)).click();
        await text(
          id === 'unbc-from' ? 'Starting point' : id === 'unbc-to' ? 'Destination' : 'Entrances',
        ).waitFor();
      } else if (id !== 'unbc-directions') {
        await testId('indoor-example-0').click();
        await text('Start').waitFor();
        if (id === 'unbc-follow') {
          await text('Start').click();
          await testId('indoor-maneuver').waitFor();
        } else if (id === 'unbc-steps') {
          await text('Steps').click();
          await testId('indoor-step-0').waitFor();
        }
      }
    }
  } else if (id.startsWith('ski-')) {
    if (ride) {
      const rendered = await p.evaluate(() => {
        const frame = document.querySelector('iframe[data-widget=SkiRide]');
        const doc = frame?.contentDocument;
        const canvas = doc?.querySelector('canvas.ride-canvas');
        const timer = doc?.querySelector('.hud-timer-value');
        const family = timer && doc.defaultView.getComputedStyle(timer).fontFamily.split(',')[0].replaceAll('"','');
        return {
          scripts: frame?.sandbox.contains('allow-scripts'),
          width: canvas?.clientWidth, height: canvas?.clientHeight,
          pixels: canvas?.width * canvas?.height,
          face: document.documentElement.dataset.appFont, family,
          registered: !!doc && [...doc.fonts].some((face) =>
            face.family.replaceAll('"','') === family && face.status === 'loaded'),
          gear: doc?.querySelector('.hud-gear-value')?.textContent,
          saved: localStorage.getItem('hart-ski-gear'),
        };
      });
      assert(rendered.scripts && rendered.pixels > 0 && rendered.width > 260 && rendered.height > 380);
      const expectedFace = { inter: 'AppPath Inter', 'sf-pro': 'AppPath SF Pro' }[rendered.face];
      if (expectedFace) {
        assert.equal(rendered.family, expectedFace, 'Ride timer used a different font from its app');
        assert(rendered.registered, 'The ride frame did not load its own copy of the app font');
      }
      assert.equal(rendered.saved, null, 'A preview wrote a gear preference in a fresh profile');
      assert.equal(rendered.gear, 'Skis');
      if (id === 'ski-last-spike-paused') await testId('ride-resume').waitFor();
      else if (id === 'ski-last-spike') await label('Pause ride').waitFor();
      else {
        const target = id === 'ski-last-spike-expanded' ? 'large' : 'medium';
        await p.locator('.pg-sheet[aria-label="Ride options"][data-detent=' + target + ']').waitFor();
        await text('Switch to snowboard').waitFor();
      }
    } else if (id === 'ski-hills') {
      await text('Revelstoke Mountain Resort').click();
      await testId('ski-hill-hart').waitFor();
    } else if (id === 'ski-runs' || id === 'ski-details') {
      await label('Find runs and lifts').click();
      await text('Runs and lifts').waitFor();
      if (id === 'ski-details') {
        await inside().locator('[data-testid^="ski-"]').first().click();
        // The camera flies over the 3D hill first. A software renderer needs time for that.
        await testId('ski-details').click({ timeout: 45000 });
        await inside().waitFor();
      }
    } else {
      await label('Map options and credits').click();
      await testId('ski-plan').waitFor();
      if (id === 'ski-route') {
        await testId('ski-plan').click();
        await testId('ski-swap').waitFor();
      } else if (id === 'ski-forecast') {
        await testId('ski-avalanche').click();
        await label('Close').click();
        await inside().waitFor({ state: 'hidden' });
        await p.getByText('Avalanche Canada', { exact: false }).last().click({ timeout: 30000 });
        await text('Avalanche forecast').waitFor();
        await p.waitForTimeout(1700);
      }
    }
  } else if (id === 'appearance') {
    await label('Appearance').click();
    await text('Accent colour').waitFor();
  } else if (id === 'regional') {
    await testId('regional-options').click();
    await text('Hide BC layers').waitFor();
    await p
      .locator('[data-testid^="regional-"]')
      .nth(1)
      .evaluate((el) => el.scrollIntoView({ block: 'center' }));
  } else if (id === 'forecast' || id === 'imagery') {
    await testId(id === 'forecast' ? 'forecast-toggle' : 'dated-imagery').click();
    await testId(id === 'forecast' ? 'forecast-layer' : 'imagery-source').waitFor();
    await p.waitForTimeout(1800);
    const opacity = testId(id + '-opacity');
    await opacity.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await opacity.press('Home');
    await opacity.press('ArrowRight');
    assert.equal(await opacity.inputValue(), '5');
    await opacity.press('End');
  } else if (id === 'trip-place') {
    await testId('trip-place').click();
    await text('Remove from trip').waitFor();
  } else if (id === 'trip-library') {
    await text('Add from library').click();
    await text('Saved places, routes and areas').waitFor();
  } else if (id === 'road' || id === 'blocks') {
    await text(id === 'road' ? 'Road' : 'Blocks').click();
    await testId('forestry-online-' + id).waitFor();
  } else if (id === 'maps-filter') {
    await label('Search maps').click();
    await p.getByPlaceholder('Find a map').fill('parks');
    await testId('mode-food').waitFor({ state: 'hidden' });
  } else if (id === 'query') {
    await p.getByPlaceholder('Search places and layers').fill('Park');
    await testId('match-place-0').waitFor();
  } else if (id === 'options') {
    await label('Map options').click();
    await p.getByRole('menuitem', { name: 'Manage downloads' }).waitFor();
  } else if (id === 'columns' || id === 'summary') {
    await text(id === 'columns' ? 'Columns' : 'Summary').click();
    await inside()
      .getByText(id === 'columns' ? 'Restore default columns' : 'Median', { exact: true })
      .first()
      .waitFor();
  } else if (id === 'favourite') {
    await testId('save-map').click();
    await testId('favourite-0').click();
    await testId('open-favourite').waitFor();
  } else if (id === 'downloadInfo') {
    await label('Download').click();
    // The progress bar above the new row can disappear mid-tap. Wait for
    // the automatic update check to finish and the row to settle.
    await testId('download-0').waitFor();
    await testId('refresh-check').waitFor();
    await testId('download-0').click();
    await testId('open-download').waitFor();
  }
  await p.waitForTimeout(id.startsWith('mode-') || id.startsWith('open-') || id === 'explore' ? 2450 : 600);
  // Forecast begins at the Layers route. Toggling it starts a second
  // request for the model and its forecast tiles after the initial map.
  const rendering = await settleMaps(p, id==='forecast' ? id : route, auditScale);
  if (id === 'unbc-library-desk') await checkLibraryDesk(p, true);
  if (rendering.review) console.warn('REVIEW', id, JSON.stringify(rendering));
  const content = await p.locator('body').innerText();
  if(id==='project-iea-data-centres'&&privateHubs){
    assert(content.toLowerCase().includes(privateHubs.hubs.length+' hub records'),'IEA totals unavailable');
    assert(rendering.maps.some(map=>map.overlays>0),'IEA pins not drawn');
  }
  assert.doesNotMatch(
    content,
    /PGMaps couldn’t display|Table unavailable|could not start|is not a function|Project unavailable|Couldn.t load (this |the )?(guide|project|story)|Unsupported project source|Unknown publication source|Unknown IEA source|Retry map/i,
  );
  if (process.env.PGMAPS_AUDIT) {
    const result = await p.evaluate(() => ({
      control: document.querySelector('[data-control]')?.dataset.control,
      detent: document.querySelector('[data-detent]')?.dataset.detent,
      face: document.documentElement.dataset.appFont,
      glass: document.querySelectorAll('[data-ios-sampled=true],.ap-frost:not([hidden])').length,
      labelCount: document.querySelectorAll('canvas[data-uikit=UILabel]').length,
      ...(document.querySelector('.pg-sheet')?{
        sheet:(()=>{
          const panel=document.querySelector('.pg-sheet');
          const rect=panel.getBoundingClientRect();
          const nav=panel.querySelector('[data-ios-navigation]');
          return {x:Math.round(rect.x),y:Math.round(rect.y),width:Math.round(rect.width),height:Math.round(rect.height),
            title:nav?.children[1]?.textContent.slice(0,60),
            overflow:nav ? nav.scrollWidth-nav.clientWidth : 0,
            offscreen:Array.from(panel.querySelectorAll('button[data-bar-item]')).filter(el=>{
              const r=el.getBoundingClientRect();
              return r.width>0 && (r.x<rect.left-1 || r.right>rect.right+1);
            }).length};
        })()
      }:{}),
      fallback: [...new Set([...document.querySelectorAll('[data-icon="Circle"]')].map((e) => e.dataset.symbol))],
      textLength: document.body.innerText.length,
      maxIcon:Math.max(0,...Array.from(document.querySelectorAll('img[data-icon]'),el=>Math.round(el.getBoundingClientRect().height))),
      widgets:[...new Set(Array.from(document.querySelectorAll('iframe[data-widget]'),n=>n.dataset.widget))],
      ...(document.querySelector('[data-testid="story-next"]')?{
         nextVisible:(()=>{
           const r=document.querySelector('[data-testid="story-next"]').getBoundingClientRect();
           return r.left>=0 && r.right<=innerWidth+1 && r.width>30 && r.height>30;
         })(),
      }:{}),
    }));
    console.log('AUDIT', id, JSON.stringify({...result,...rendering}));
    assert(result.maxIcon<80,id+' stretched toolbar icon');
    assert.notEqual(result.nextVisible,false,id+' chapter arrow outside the viewport');
  }
  await p.screenshot({ path: out + '/' + id + '.png' });
  if (id === 'unbc-library-desk') await clearLibraryDesk(p);
  if (id === 'sample-loop') {
    const planner = p.getByRole('dialog', { name: 'Plan a walk', exact: true });
    assert(await planner.isVisible());
    assert(await p.locator('.ap-island').isHidden());
    assert(await p.locator('.ap-home').isHidden());
    await planner.getByRole('button', { name: 'Loop 2', exact: true }).tap();
    await text('2.74 km · 41 min').waitFor();
    await planner.getByRole('button', { name: 'Loop 1', exact: true }).tap();
    await text('2.77 km · 41 min').waitFor();
    await planner.getByRole('button', { name: '3 trails', exact: true }).tap();
    await text('Willow Walk').waitFor();
  }
  if (id==='project-iea-data-centres' && !privateHubs && content.includes('Choose snapshot')) {
    // The guide keeps the real import screen. Only the test opens temporary,
    // synthetic records after that screenshot, first invalid and then valid.
    const upload = async (name,buffer) => {
      const chooser = p.waitForEvent('filechooser',{timeout:20000*auditScale});
      await text('Choose snapshot').click();
      await (await chooser).setFiles({name,mimeType:name.endsWith('.gz')?'application/gzip':'application/json',buffer});
    };
    await upload('invalid.json',Buffer.from('{"hubs":[]}'));
    await p.getByText('Choose a valid PGMaps hub snapshot',{exact:false}).first().waitFor();
    const {gzipSync}=await import('node:zlib');
    const hubs=[ 'greater','less' ].map((type,i)=>({
      hub_name:'Test hub '+i,market:'XX',type,latitude:52+i,longitude:-122+i,value:7+i,
    }));
    await upload('hubs.json.gz',gzipSync(JSON.stringify({hubs})));
    await p.waitForFunction(()=>document.body.innerText.includes('2 hub records'),null,{timeout:45000*auditScale});
    assert(!/Choose snapshot|Retry map|Choose a valid PGMaps/.test(await p.locator('body').innerText()));
    console.log('Verified local IEA file validation and hub rendering');
  }
  console.log('OK', id, content.split('\n').slice(1, 5).join(' ').slice(0, 90));
}
try {
  const only = process.argv.slice(2).map((id) => (id === 'flight' ? 'project-flight-paths' : id));
  const checks = [...Object.values(pages).flat(), ...maps, ...Object.values(projects).flat()];
  assert.equal(new Set(checks.map(([id]) => id)).size, checks.length);
  for (const id of only)
    assert(
      checks.some(([key]) => key === id),
      'Unknown PGMaps view ' + id,
    );
  for (const [id, title, , route = id] of checks) {
    if (only.length && !only.includes(id)) continue;
    if(!p || p.isClosed() || visits>=16) await newPage();
    visits++;
    try {
      await visit(id, title, route);
    } catch (e) {
      console.error('Failed', id, e.message.slice(0, 140));
      errors.push([id, e.message.slice(0, 140)]);
      await p.screenshot({ path: 'dist/pgmaps-failed-' + id + '.png' }).catch(() => {});
      visits=Infinity;
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
