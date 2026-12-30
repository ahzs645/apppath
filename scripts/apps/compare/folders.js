// Compares two folders of the board's kept pictures and writes changes.json,
// which board/changes.js reads.
//   npm run compare -- --from <folder> --to <folder> --out <folder>
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { describeChanges } from './words.js';

const ending = /(\.dark)?\.webp$/;
function readFolder(folder) {
  const pictures = new Map();
  for (const name of readdirSync(folder).sort()) {
    const match = name.match(ending);
    if (!match) continue;
    const id = name.replace(ending, '');
    if (!pictures.has(id)) pictures.set(id, {});
    pictures.get(id)[match[1] ? 'dark' : 'light'] = join(folder, name);
  }
  const file = join(folder, 'inspections.json');
  return { pictures, measured: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {} };
}

// The controls that shoot.js measured, as words.js knows them.
export const controlsOf = (row, height = 874) =>
  (row?.controls || []).map(([role, label, , box]) => ({
    role,
    label,
    value: '',
    box,
    below: box[1] >= height,
  }));
// The phone draws its clock and battery itself. They are not part of the app.
const statusBar = 50;
const places = (n) => (n === 1 ? 'one place' : n + ' places');

export async function compareFolders(from, to, { told = () => {} } = {}) {
  const [before, after] = [from, to].map(readFolder);
  const screens = {};
  const pairs = [];
  for (const id of new Set([...before.pictures.keys(), ...after.pictures.keys()])) {
    const [old, now] = [before.pictures.get(id), after.pictures.get(id)];
    // The light picture stands for the view, if it has one.
    const lead = old?.light || now?.light ? 'light' : 'dark';
    if (!old?.[lead] || !now?.[lead]) {
      screens[id] = { kind: old?.[lead] ? 'gone' : 'added', words: [] };
      continue;
    }
    // A screen that was never measured says nothing about its controls.
    const measured = [before, after].every((side) => side.measured[id]?.controls);
    const words = !measured
      ? []
      : describeChanges(controlsOf(before.measured[id]), controlsOf(after.measured[id])).map(
          ({ text }) => text,
        );
    if (words.length) screens[id] = { kind: 'changed', words };
    for (const scheme of ['light', 'dark']) {
      if (!old[scheme] || !now[scheme]) continue;
      const files = [old, now].map((row) => readFileSync(row[scheme]));
      if (!files[0].equals(files[1])) pairs.push({ id, scheme, files });
    }
  }
  if (pairs.length) {
    // A browser has a decoder for WebP. The page is not on the network.
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
    try {
      const page = await browser.newPage();
      const host = 'http://compare.invalid/';
      await page.route('**/*', (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
        if (pathname !== '/difference.js') return route.abort();
        const body = readFileSync(fileURLToPath(new URL('./difference.js', import.meta.url)), 'utf8');
        return route.fulfill({ contentType: 'text/javascript', body });
      });
      await page.goto(host);
      for (const [i, { id, scheme, files }] of pairs.entries()) {
        const { boxes: all, share } = await page.evaluate(
          async (sources) => {
            const { findDifference } = await import('./difference.js');
            const pictures = await Promise.all(
              sources.map(async (source) => {
                const blob = await (await fetch('data:image/webp;base64,' + source)).blob();
                const image = await createImageBitmap(blob);
                const context = new OffscreenCanvas(image.width, image.height).getContext('2d', {
                  willReadFrequently: true,
                });
                context.drawImage(image, 0, 0);
                return context.getImageData(0, 0, image.width, image.height);
              }),
            );
            return findDifference(...pictures, { lossy: true });
          },
          files.map((file) => file.toString('base64')),
        );
        const boxes = all.filter(({ box }) => box[1] + box[3] > statusBar);
        told(i + 1, pairs.length);
        // Pictures are kept at the size of the phone, so a pixel is a point.
        if (boxes.length) {
          screens[id] ||= { kind: 'changed', words: [] };
          screens[id][scheme] = {
            share: Number(share.toFixed(5)),
            boxes: boxes.map(({ box }) => box),
            moved: boxes.flatMap(({ from: old, box }) => (old ? [{ from: old, box }] : [])),
          };
        }
      }
    } finally {
      await browser.close();
    }
  }
  for (const row of Object.values(screens))
    if (row.kind === 'changed' && !row.words.length) {
      const seen = row.light ? row.light : row.dark;
      const only = row.light ? '' : ' in dark mode';
      row.words.push(`The look changed in ${places(seen.boxes.length)}${only}`);
    }
  const count = (kind) => Object.values(screens).filter((row) => row.kind === kind).length;
  return {
    version: 1,
    counts: {
      added: count('added'),
      gone: count('gone'),
      changed: count('changed'),
      same: [...before.pictures.keys()].filter((id) => !screens[id]).length,
    },
    screens: Object.fromEntries(Object.entries(screens).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { from: { type: 'string' }, to: { type: 'string' }, out: { type: 'string' } },
  });
  for (const name of ['from', 'to', 'out']) if (!values[name]) throw Error(`Say which folder with --${name}`);
  const changes = await compareFolders(resolve(values.from), resolve(values.to), {
    told: (done, all) => done % 50 === 0 && console.log(done + ' of ' + all),
  });
  mkdirSync(resolve(values.out), { recursive: true });
  writeFileSync(join(resolve(values.out), 'changes.json'), JSON.stringify(changes) + '\n');
  const { added, gone, changed, same } = changes.counts;
  console.log(`${changed} changed, ${added} added, ${gone} gone, ${same} the same`);
  for (const [id, { kind, words }] of Object.entries(changes.screens)) {
    console.log(`  ${id}: ${kind}`);
    for (const text of words.slice(0, 5)) console.log('    ' + text);
  }
}
