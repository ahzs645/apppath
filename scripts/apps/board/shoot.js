// Takes the board's still pictures of every view in a real browser. It only
// takes the ones that are missing, so it can stop and go on later.
//   npm run pictures                       what is missing
//   npm run pictures -- --pull             start from the published pictures
//   npm run pictures -- --match ^uikit --again
//   npm run pictures -- --look             measure again without new pictures
import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { phoneSize, usual, usualFor } from '../views/settings.js';
import { flowRows, readFlows } from './flows.js';
import { pictureFile, pictureFolder, pinsOf, unpackInspections } from './pack.js';

const { values } = parseArgs({
  options: {
    match: { type: 'string', default: '' },
    scheme: { type: 'string', default: 'light,dark' },
    workers: { type: 'string', default: '3' },
    seconds: { type: 'string', default: '0' },
    again: { type: 'boolean', default: false },
    pull: { type: 'boolean', default: false },
    // Only look for findings, components and controls, without new pictures.
    look: { type: 'boolean', default: false },
  },
});
const base = process.env.PAGES_URL;
assert(base, 'Set PAGES_URL to a built Pages site');
const out = resolve(pictureFolder);
mkdirSync(out, { recursive: true });
if (values.pull) {
  execFileSync('git', ['fetch', '-q', 'origin', 'gh-pages']);
  execSync(`git archive FETCH_HEAD lab/pictures | tar -x --strip-components=2 -C "${out}"`);
  // The site keeps these three in another form. Without them, the screens that are
  // not taken again would lose their measurements, arrows and commits.
  const save = (name, value) => writeFileSync(join(out, name), JSON.stringify(value));
  const load = (name) => JSON.parse(readFileSync(join(out, name), 'utf8'));
  const shown = (name) =>
    JSON.parse(execFileSync('git', ['show', 'FETCH_HEAD:lab/history/' + name], { maxBuffer: 2 ** 28 }));
  save('inspections.json', unpackInspections(load('inspections.json')));
  save('starts.json', load('list.json').starts || {});
  const { views } = shown(shown('index.json').versions[0].id + '.json');
  save(
    'taken.json',
    Object.fromEntries(
      Object.entries(views)
        .filter(([, { at }]) => at)
        .map(([id, { at, light, dark }]) => [id, { ...(light && { light: at }), ...(dark && { dark: at }) }]),
    ),
  );
}
const views = await (await fetch(new URL('lab/views/catalogue.json', base))).json();
const flows = readFlows(await (await fetch(new URL('lab/board/flows.txt', base))).text());
assert.deepEqual(flows.problems, []);
const rows = [...views, ...flowRows(flows.flows, views)];
const startsFile = join(out, 'starts.json');
const starts = existsSync(startsFile) ? JSON.parse(readFileSync(startsFile, 'utf8')) : {};
const lookedFile = join(out, 'inspections.json');
const looked = existsSync(lookedFile) ? JSON.parse(readFileSync(lookedFile, 'utf8')) : {};
// Which commit of the app each picture shows. Without it, a picture that was
// never retaken would look like a screen that did not change.
const takenFile = join(out, 'taken.json');
const taken = existsSync(takenFile) ? JSON.parse(readFileSync(takenFile, 'utf8')) : {};
const pins = pinsOf(readFileSync(new URL('../setup.sh', import.meta.url), 'utf8'));
const jobs = values.scheme
  .split(',')
  .flatMap((scheme) => rows.map((row) => ({ row, scheme })))
  .filter(
    ({ row, scheme }) =>
      new RegExp(values.match).test(row.id) &&
      // The long ride has to download its own simulator. The many stories look
      // much the same in dark mode, so they only come in light.
      !row.id.startsWith('ski-last-spike') &&
      (scheme === 'light' || row.group !== 'Map stories') &&
      (values.look
        ? existsSync(join(out, pictureFile(row.id, scheme))) && (values.again || !looked[row.id]?.[scheme])
        : values.again || !existsSync(join(out, pictureFile(row.id, scheme)))),
  );
const total = jobs.length;
const until = values.seconds > 0 ? Date.now() + values.seconds * 1000 : Infinity;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
const host = new URL('lab/pictures/__shoot.html', base).href;
const problems = [];
let done = 0;

async function worker() {
  let page,
    asked = 0;
  async function start() {
    await page?.context().close();
    const context = await browser.newContext({ viewport: { width: 1000, height: 1000 } });
    page = await context.newPage();
    page.on('request', () => (asked = Date.now()));
    await page.route(host, (route) =>
      route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0">' }),
    );
    await page.goto(host);
    await page.evaluate(async () => {
      const load = (name) => import(new URL('../views/' + name, location.href).href);
      const [
        { isVisible },
        { galleryPrograms, programOf },
        { phoneAddress },
        { replay },
        { startsOf },
        { measure },
      ] = await Promise.all(
        [
          'ready.js',
          'programs.js',
          'settings.js',
          'recorder.js',
          '../board/flows.js',
          '../board/measure.js',
        ].map(load),
      );
      const parts = await (await fetch(new URL('../views/components.json', location.href))).json();
      globalThis.look = (settings) =>
        measure(document.querySelector('iframe').contentWindow, settings, parts);
      globalThis.follow = async ({ steps = [], links = [] }) => {
        const frame = document.querySelector('iframe');
        const { problem } = await replay(frame, steps, { quick: true });
        // The last screen may still be moving in.
        await new Promise((next) => setTimeout(next, 900));
        return { problem, starts: startsOf(frame.contentWindow, links) };
      };
      const prepare = galleryPrograms();
      globalThis.show = (row, settings, [width, height]) => {
        document.querySelector('iframe')?.remove();
        const frame = document.createElement('iframe');
        frame.style.cssText = `border:0;display:block;width:${width}px;height:${height}px`;
        prepare(frame, programOf(row.view || row));
        // Without a listener the app writes its haptics on the screen.
        frame.appPathFeedback = () => {};
        frame.src = phoneAddress(row, settings, 'page', new URL('../../', location.href));
        document.body.append(frame);
      };
      globalThis.state = (row) => {
        const doc = document.querySelector('iframe').contentDocument;
        return doc?.documentElement && doc.URL !== 'about:blank' ? isVisible(doc, row.view || row) : '';
      };
      // Pictures go into the site, so keep each small.
      globalThis.shrink = async (source) => {
        const picture = await createImageBitmap(
          await (await fetch('data:image/png;base64,' + source)).blob(),
        );
        const canvas = document.createElement('canvas');
        Object.assign(canvas, { width: picture.width, height: picture.height });
        canvas.getContext('2d').drawImage(picture, 0, 0);
        return canvas.toDataURL('image/webp', 0.62).split(',')[1];
      };
    });
  }
  await start();
  for (let job; Date.now() < until && (job = jobs.shift());) {
    const { row, scheme } = job;
    try {
      const settings = { ...usual, scheme, device: usualFor(row), clock: 'test' };
      const [width, height] = phoneSize(settings);
      await page.evaluate(
        ([row, settings, size]) => show(row, settings, size),
        [row, settings, [width, height]],
      );
      const end = Date.now() + 60000;
      let state;
      while ((state = await page.evaluate((row) => globalThis.state(row), row)) !== 'ready') {
        if (state === 'manual' || Date.now() > end) throw Error('it did not finish opening');
        await page.waitForTimeout(100);
      }
      if (row.links) {
        await page.waitForTimeout(row.app === 'PGMaps' ? 1300 : 500);
        const { problem, starts: from } = await page.evaluate((row) => follow(row), row);
        if (problem) throw Error(problem);
        if (scheme === 'light') starts[row.id] = from;
      }
      // Then the map's tiles, and the end of the opening animation.
      await page.waitForTimeout(row.app === 'PGMaps' ? 1300 : 700);
      for (let i = 0; i < 80 && Date.now() - asked < 900; i++) await page.waitForTimeout(100);
      const { parts, controls, ...findings } = await page.evaluate((settings) => look(settings), settings);
      looked[row.id] = { ...looked[row.id], parts, controls, [scheme]: findings };
      if (values.look) {
        if (++done % 25 === 0) {
          console.log(done + ' of ' + total);
          writeFileSync(lookedFile, JSON.stringify(looked));
        }
        continue;
      }
      const png = await page.screenshot({ clip: { x: 0, y: 0, width, height } });
      const data = await page.evaluate((source) => shrink(source), png.toString('base64'));
      writeFileSync(join(out, pictureFile(row.id, scheme)), Buffer.from(data, 'base64'));
      taken[row.id] = { ...taken[row.id], [scheme]: pins[row.app === 'PGMaps' ? 'PGMaps' : 'TCGer'] };
      done++;
      if (done % 25 === 0) console.log(done + ' of ' + total);
    } catch (error) {
      problems.push(row.id + ' ' + scheme + ': ' + String(error.message).split('\n')[0]);
      await start();
    }
  }
}
await Promise.all(Array.from({ length: Number(values.workers) }, worker));
await browser.close();
writeFileSync(startsFile, JSON.stringify(starts));
writeFileSync(takenFile, JSON.stringify(taken));
writeFileSync(lookedFile, JSON.stringify(looked));
console.log(done, values.look ? 'measured,' : 'pictures taken,', jobs.length, 'left');
for (const problem of problems) console.log('  ' + problem);
// Views which are no longer in the list lose their picture in pack.js.
if (problems.length) process.exitCode = 1;
