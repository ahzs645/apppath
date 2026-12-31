// Puts the instant preview's pictures beside those of Apple's simulator and says how
// much of each screen differs. Take both first:
//
//   node scripts/apps/research/samples/instant.js --pictures
//   python3 -I scripts/apps/research/samples/simulator.py
//   node scripts/apps/research/samples/compare.js [project[/screen] …] [--dark] [--sheets] [--save]
//
// --sheets writes dist/samples/sheets/*.png: iOS left, the preview right, worst first.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng, writePng } from './png.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, '../../../../dist/samples');
const options = new Set(process.argv.slice(2).filter((word) => word.startsWith('--')));
const names = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const look = options.has('--dark') ? 'dark' : 'light';
const width = 402;
const height = 874;
// The simulator's picture has no camera cutout, and its status bar is not the app's.
const top = 54;
// And no line for the home gesture.
const bottom = height - 16;

// The average colour of each point, whatever the scale of the picture.
export function points({ data, width: w }) {
  const scale = Math.round(w / width);
  const small = new Float32Array(width * height * 3);
  for (let y = 0; y < height * scale; y++)
    for (let x = 0; x < width * scale; x++) {
      const from = (y * w + x) * 4;
      const to = (Math.floor(y / scale) * width + Math.floor(x / scale)) * 3;
      for (let c = 0; c < 3; c++) small[to + c] += data[from + c] / scale / scale;
    }
  return small;
}
// The share of 6 point squares whose average colour is visibly another one. Letters of
// another font give nearly the same squares; a part that is missing or moved does not.
const cell = 6;
export function difference(a, b) {
  let cells = 0;
  let other = 0;
  for (let y = top; y + cell <= bottom; y += cell)
    for (let x = 0; x + cell <= width; x += cell) {
      let far = 0;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let i = 0; i < cell; i++)
          for (let j = 0; j < cell; j++) {
            const at = ((y + i) * width + x + j) * 3 + c;
            sum += a[at] - b[at];
          }
        far = Math.max(far, Math.abs(sum) / cell / cell);
      }
      cells++;
      if (far > 24) other++;
    }
  return (100 * other) / cells;
}

const known = JSON.parse(readFileSync(join(here, 'projects.json'), 'utf8')).map(({ name }) => name);
const rows = [];
for (const project of readdirSync(join(out, 'ios')).sort()) {
  // The pictures of a probe count only when you name it.
  if (!names.length && !known.includes(project)) continue;
  for (const file of readdirSync(join(out, 'ios', project)).sort()) {
    if (!file.endsWith(`-${look}.png`)) continue;
    const name = file.slice(0, -`-${look}.png`.length);
    if (names.length && !names.some((n) => n === project || n === `${project}/${name}`)) continue;
    const mine = join(out, 'instant', project, file);
    if (!existsSync(mine)) continue;
    const pair = [join(out, 'ios', project, file), mine].map((path) => points(readPng(readFileSync(path))));
    rows.push({ project, name, differs: difference(...pair), pair });
  }
}
rows.sort((a, b) => b.differs - a.differs);
if (options.has('--sheets')) {
  const folder = join(out, 'sheets');
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const across = 4;
  const gap = 12;
  for (let first = 0; first < rows.length; first += across) {
    const part = rows.slice(first, first + across);
    const wide = part.length * (width * 2 + gap * 2);
    const data = new Uint8Array(wide * height * 4).fill(255);
    part.forEach(({ pair }, i) =>
      pair.forEach((picture, side) => {
        const left = i * (width * 2 + gap * 2) + side * (width + 2);
        for (let y = 0; y < height; y++)
          for (let x = 0; x < width + gap; x++) {
            const to = (y * wide + left + x) * 4;
            if (to + 3 >= data.length || left + x >= wide) continue;
            for (let c = 0; c < 3; c++)
              data[to + c] = x < width ? picture[(y * width + x) * 3 + c] : side ? 255 : 0;
          }
      }),
    );
    const file = String(first / across).padStart(2, '0') + '.png';
    writeFileSync(join(folder, file), writePng({ data, width: wide, height }));
    console.log(
      file,
      part.map(({ project, name, differs }) => `${project}/${name} ${differs.toFixed(1)}`).join(' | '),
    );
  }
}
const mean = (list) => list.reduce((sum, { differs }) => sum + differs, 0) / list.length;
const middle = (list) =>
  list.map(({ differs }) => differs).sort((a, b) => a - b)[Math.floor(list.length / 2)];
const summary = {};
for (const project of [...new Set(rows.map((row) => row.project))].sort()) {
  const mineOnly = rows.filter((row) => row.project === project);
  summary[project] = {
    screens: mineOnly.length,
    middle: +middle(mineOnly).toFixed(1),
    mean: +mean(mineOnly).toFixed(1),
    worst: mineOnly[0].name,
  };
}
if (!options.has('--sheets'))
  for (const { project, name, differs } of rows.slice(0, 40))
    console.log(differs.toFixed(1).padStart(5), project + '/' + name);
console.table(summary);
if (rows.length)
  console.log(
    `${rows.length} screens differ by ${middle(rows).toFixed(1)}% in the middle, ${mean(rows).toFixed(1)}% on average`,
  );
if (!names.length)
  writeFileSync(
    join(out, `compare-${look}.json`),
    JSON.stringify(
      rows.map(({ project, name, differs }) => ({ project, name, differs: +differs.toFixed(1) })),
      null,
      1,
    ) + '\n',
  );
if (options.has('--save') && !names.length) {
  const path = join(here, 'results.json');
  const results = JSON.parse(readFileSync(path, 'utf8'));
  results[look === 'dark' ? 'simulatorDark' : 'simulator'] = summary;
  writeFileSync(path, JSON.stringify(results, null, 2) + '\n');
}
