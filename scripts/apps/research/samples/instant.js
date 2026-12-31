// Draws the sample apps' SwiftUI screens with the instant preview's engine, in
// Node, and counts what it could not do. Nothing of the samples is run: the
// engine reads their source as text. Pictures and results go to dist/samples.
//
//   node scripts/apps/research/samples/instant.js [project] [screen] [--pictures] [--all] [--save]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, gunzipSync, crc32 } from 'node:zlib';

// The page's engine makes a canvas picture, which Node does not have.
globalThis.ImageData ??= class {
  constructor(data, width, height) {
    Object.assign(this, { data, width, height });
  }
};
const { createEngine } = await import('../../instant/page/engine.js');

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../../../..');
const clones = join(root, '.sources/samples');
const out = join(root, 'dist/samples');
const words = process.argv.slice(2).filter((word) => !word.startsWith('--'));
const pictures = process.argv.includes('--pictures');
const [onlyProject, onlyScreen] = words;
const wrapper = 'App/AppPathSample.swift';

const packed = join(root, 'dist/pages/lab/instant/engine.wasm.gz');
if (!existsSync(packed)) throw Error('Build the engine first: ' + packed);
const program = await WebAssembly.compile(gunzipSync(readFileSync(packed)));

const kinds = new Set(['.swift', '.json', '.png', '.jpg', '.jpeg', '.svg', '.pdf', '.strings', '.xcstrings']);
function filesOf(project) {
  const files = {};
  for (const folder of project.draw || project.sources) {
    const top = join(clones, project.name, folder);
    for (const entry of readdirSync(top, { recursive: true, withFileTypes: true })) {
      const path = join(entry.parentPath, entry.name);
      if (!entry.isFile() || !kinds.has(extname(entry.name).toLowerCase())) continue;
      const name = 'App/' + relative(join(clones, project.name), path);
      if (extname(path) !== '.swift') files[name] = new Uint8Array(readFileSync(path));
      else {
        // A flag that the project's own guide says to turn on. Only in memory.
        const text = readFileSync(path, 'utf8');
        files[name] = (project.flags || []).reduce(
          (t, flag) => t.replaceAll('#if ' + flag, '#if true'),
          text,
        );
      }
    }
  }
  return files;
}
// ComponentLab lists its pages in the code: LabItem("id", "title", …) { SomeView() }
function labItems(files) {
  const found = [];
  for (const [path, text] of Object.entries(files)) {
    if (typeof text !== 'string') continue;
    for (const [, id, , view] of text.matchAll(
      /LabItem\(\s*"([^"]+)",\s*"([^"]+)"[\s\S]*?\)\s*\{\s*(\w+\([^)]*\))\s*\}/g,
    ))
      found.push({ name: id, view: `NavigationStack { ${view} }`, file: path });
  }
  return found;
}
function png({ data, width, height }) {
  const chunk = (type, body) => {
    const bytes = Buffer.concat([Buffer.from(type), body]);
    const size = Buffer.alloc(4);
    const sum = Buffer.alloc(4);
    size.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(bytes) >>> 0);
    return Buffer.concat([size, bytes, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++)
    rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// What the engine says about a screen, from bad to harmless:
//  stopped   a runtime fault: part of the screen is not evaluated
//  gaps      a grey box, an unknown name or a missing modifier of the app's code
//  near      drawn, but with an approximation or a modifier that does nothing
//  clean     nothing to report
const stops = (d) => d.severity === 'error' && !d.code.startsWith('syntax.');
const gap = ({ code }) =>
  /^(view\.(unsupported|not-a-view|too-large)$|runtime\.|syntax\.|asset\.(missing|unsupported)|navigation\.)/.test(
    code,
  );
// The engine has no Chinese font, which marks nearly every page of three projects.
// It is counted once, apart from the grade.
const near = ({ code }) => /^(view\.|symbol\.|asset\.|font\.)/.test(code) && code !== 'font.missing-glyph';

function* walk(nodes) {
  for (const node of nodes || []) {
    yield node;
    yield* walk(node.children);
  }
}
const treeOf = (engine) => engine.call('get_ui_tree', { include: ['frames'] }).data.elements || [];
// A segment that is chosen differs only in the picture.
const signature = (engine) =>
  JSON.stringify([...walk(treeOf(engine))].map(({ role, label, value }) => [role, label, value])) +
  crc32(engine.draw(1).data);

// Uses up to eight controls until one changes the screen: taps, or types in a
// field. A change that only a button in the phone's bars made is named apart.
function tryTap(engine) {
  const all = [...walk(treeOf(engine))].filter(
    ({ role, enabled, offscreen }) =>
      /^(button|toggle|menu|segment|tab|stepper|picker|datePicker|colorPicker|slider|textField|secureField|textEditor|searchField|link|disclosure)$/i.test(
        role,
      ) &&
      enabled !== false &&
      !offscreen,
  );
  // One of each kind first, those in the middle of the screen before the bars.
  const place = ({ frame }) => (frame && frame[1] > 110 && frame[1] < 760 ? 0 : 1);
  const seen = {};
  const tried = all
    .sort((a, b) => place(a) - place(b))
    .map((node) => [(seen[node.role] = (seen[node.role] || 0) + 1), node])
    .sort((a, b) => place(a[1]) - place(b[1]) || a[0] - b[0])
    .slice(0, 8)
    .map(([, node]) => node);
  if (!tried.length) return 'no control';
  for (const node of tried) {
    const before = signature(engine);
    let answer = /field|editor/i.test(node.role)
      ? engine.call('type_text', { target: node.ref, text: 'Abc' })
      : node.role === 'slider'
        ? engine.call('tap', {
            target: {
              point: { x: node.frame[0] + node.frame[2] * 0.8, y: node.frame[1] + node.frame[3] / 2 },
            },
          })
        : engine.call('tap', { target: node.ref });
    if (answer.error && onlyScreen) console.log(node.role, answer.summary);
    if (answer.error) continue;
    if (signature(engine) !== before) return place(node) ? 'bar only' : 'changed';
  }
  return 'no change: ' + tried.map(({ role, label }) => role + ' ' + (label || '')).join(', ');
}

const projects = JSON.parse(readFileSync(join(here, 'projects.json'), 'utf8'));
const report = [];
const began = Date.now();
for (const project of projects) {
  if (onlyProject && project.name !== onlyProject) continue;
  if (!project.screens.length) continue;
  const files = filesOf(project);
  const screens = (project.screens === 'LabItem' ? labItems(files) : project.screens).filter(
    ({ name }) => !onlyScreen || name === onlyScreen,
  );
  files[wrapper] =
    'import SwiftUI\n' + screens.map(({ name, view }) => `#Preview("${name}") {\n    ${view}\n}\n`).join('');
  let engine = await createEngine(program, files);
  const result = { project: project.name, screens: [] };
  let syntax;
  for (const [index, { name, file }] of screens.entries()) {
    const row = { name, ...(file && { file: file.replace(/^App\//, '') }) };
    result.screens.push(row);
    const open = (appearance) => {
      engine.call('set_environment', { appearance, device: 'iphone-17-pro' });
      return engine.call('open_preview', { path: '/project/' + wrapper, root: '/project', preview: index });
    };
    try {
      const answer = open('light');
      if (answer.error) throw Error(answer.summary);
      engine.call('set_environment', { appearance: 'light', device: 'iphone-17-pro' });
      if (onlyScreen)
        console.log(JSON.stringify(engine.call('get_ui_tree', {}).data, null, 1).slice(0, 6000));
      const picture = engine.draw(1);
      if (!picture) throw Error('Nothing was drawn');
      const colours = new Set(new Uint32Array(picture.data.buffer));
      const said = engine.call('get_diagnostics', {}).data.diagnostics || [];
      syntax ??= said
        .filter(({ code }) => code.startsWith('syntax.'))
        .map(({ file, message }) => file + ': ' + message);
      const own = said.filter(
        ({ category, code }) => category !== 'hig' && !/^(import|decl|project|app|file|syntax)\./.test(code),
      );
      row.elements = [...walk(treeOf(engine))].filter(({ label }) => label).length;
      row.grade =
        colours.size < 4 || !row.elements
          ? 'blank'
          : own.some(stops)
            ? 'stopped'
            : own.some(gap)
              ? 'gaps'
              : own.some(near)
                ? 'near'
                : 'clean';
      row.said = [...new Set(own.map(({ code, severity, message }) => `${code} [${severity}] ${message}`))];
      row.noGlyphs = own.some(({ code }) => code === 'font.missing-glyph');
      row.hig = said.filter(({ category }) => category === 'hig').length;
      if (pictures) {
        const folder = join(out, 'instant', project.name);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, name + '-light.png'), png(picture));
        engine.call('set_environment', { appearance: 'dark' });
        writeFileSync(join(folder, name + '-dark.png'), png(engine.draw(1)));
        engine.call('set_environment', { appearance: 'light' });
      }
      row.tap = tryTap(engine);
    } catch (error) {
      row.grade = 'error';
      row.said = [String(error.message).slice(0, 300)];
      row.tap = 'not tried';
      // A trap leaves the engine unusable, so the next screen has a new one.
      if (error instanceof WebAssembly.RuntimeError) engine = await createEngine(program, files);
    }
  }
  result.syntax = syntax || [];
  report.push(result);
  const count = (key, value) => result.screens.filter((row) => row[key]?.split(':')[0] === value).length;
  console.log(
    project.name.padEnd(44),
    `${screens.length} screens:`,
    ['clean', 'near', 'gaps', 'stopped', 'blank', 'error']
      .map((grade) => `${count('grade', grade)} ${grade}`)
      .join(', '),
    `· taps ${count('tap', 'changed')} changed, ${count('tap', 'bar only')} bar only, ${count('tap', 'no change')} no change, ${count('tap', 'no control')} no control`,
    `· ${Math.round((Date.now() - began) / 1000)} s`,
  );
}
mkdirSync(out, { recursive: true });
if (!words.length) writeFileSync(join(out, 'instant.json'), JSON.stringify(report, null, 2) + '\n');
// Keeps the counts in results.json, so that a later engine can be compared.
if (process.argv.includes('--save') && !words.length) {
  const path = join(here, 'results.json');
  const results = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const count = (rows, key) => {
    const counts = {};
    for (const row of rows) {
      const value = row[key].split(':')[0];
      counts[value] = (counts[value] || 0) + 1;
    }
    return counts;
  };
  results.instant = Object.fromEntries(
    report.map(({ project, screens }) => [
      project,
      { screens: screens.length, drawn: count(screens, 'grade'), controls: count(screens, 'tap') },
    ]),
  );
  writeFileSync(path, JSON.stringify(results, null, 2) + '\n');
}
// The most common gaps, each counted once per screen, by the name in the message.
const nameOf = (line) => {
  const [, code, message] = line.match(/^(\S+) \[\w+\] (.*)$/s) || [, 'error', line];
  if (code === 'font.missing-glyph') return 'a font for Chinese';
  const [, call] = message.match(/No overload of `([\w.]+)`/) || [];
  if (call) return 'arguments that `' + call + '` does not take';
  if (/wraps a UIKit view/.test(message)) return 'a UIKit view inside SwiftUI';
  if (/^symbol\./.test(code)) return 'an SF Symbol without an exact match';
  if (/^asset\./.test(code)) return 'a picture or colour of the app';
  return (
    code +
    '  ' +
    message
      .replace(/ at \S+:\d+.*$/, '')
      .split('; it ')[0]
      .slice(0, 130)
  );
};
const totals = new Map();
for (const { project, screens } of report)
  for (const { said = [] } of screens)
    for (const name of new Set(said.map(nameOf))) {
      const total = totals.get(name) || { screens: 0, projects: new Set() };
      total.screens++;
      total.projects.add(project);
      totals.set(name, total);
    }
console.log('\nMost common messages: screens, projects');
for (const [name, total] of [...totals]
  .sort((a, b) => b[1].screens - a[1].screens)
  .slice(0, process.argv.includes('--all') ? undefined : 40))
  console.log(String(total.screens).padStart(5), String(total.projects.size).padStart(3), name);
