// Draws the sample apps' SwiftUI screens with the instant preview's engine, in
// Node, and counts what it could not do. Nothing of the samples is run: the
// engine reads their source as text. Pictures and results go to dist/samples.
//
//   node scripts/apps/research/samples/instant.js [project] [screen] [--pictures] [--all] [--save]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { crc32, gunzipSync } from 'node:zlib';
import { availableParallelism } from 'node:os';
import { writePng } from './png.js';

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
const args = process.argv.slice(2);
// Your own folder of Swift files with a screens.json, as simulator.py takes it.
const probe = args.includes('--probe') && resolve(args.splice(args.indexOf('--probe'), 2)[1]);
const words = args.filter((word) => !word.startsWith('--'));
const pictures = process.argv.includes('--pictures');
const [onlyProject, onlyScreen] = words;
const wrapper = 'App/AppPathSample.swift';

const packed = join(root, 'dist/pages/lab/instant/engine.wasm.gz');
if (!existsSync(packed)) throw Error('Build the engine first: ' + packed);
const program = await WebAssembly.compile(gunzipSync(readFileSync(packed)));
// The page brings a font when a text on the screen needs it.
function bringFonts(engine) {
  for (let i = 0; i < 4; i++) {
    const asked = engine.call('get_diagnostics', {}).state.fonts || [];
    if (!asked.length) return;
    for (const name of asked) {
      const file = join(root, 'dist/pages/lab/instant/fonts', name + '.ttf.gz');
      engine.addFont(name, existsSync(file) ? gunzipSync(readFileSync(file)) : new Uint8Array());
    }
  }
}

const kinds = new Set(['.swift', '.json', '.png', '.jpg', '.jpeg', '.svg', '.pdf', '.strings', '.xcstrings']);
function filesOf(project) {
  const files = {};
  const home = project.home || join(clones, project.name);
  for (const folder of project.draw || project.sources) {
    const top = join(home, folder);
    for (const entry of readdirSync(top, { recursive: true, withFileTypes: true })) {
      const path = join(entry.parentPath, entry.name);
      if (!entry.isFile() || !kinds.has(extname(entry.name).toLowerCase())) continue;
      const name = 'App/' + relative(home, path);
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

const projects = probe
  ? [
      {
        name: basename(probe),
        home: probe,
        sources: ['.'],
        screens: JSON.parse(readFileSync(join(probe, 'screens.json'), 'utf8')),
      },
    ]
  : JSON.parse(readFileSync(join(here, 'projects.json'), 'utf8'));
// The screens of a project from `from` on, `step` apart, with an engine of their own.
async function draw({ index, from, step }) {
  const project = projects[index];
  const files = filesOf(project);
  const screens = screensOf(project, files);
  files[wrapper] =
    'import SwiftUI\n' + screens.map(({ name, view }) => `#Preview("${name}") {\n    ${view}\n}\n`).join('');
  let engine = await createEngine(program, files);
  const rows = [];
  let syntax;
  for (let number = from; number < screens.length; number += step) {
    const { name, file } = screens[number];
    const row = { name, ...(file && { file: file.replace(/^App\//, '') }) };
    rows.push([number, row]);
    const open = (appearance) => {
      engine.call('set_environment', { appearance, device: 'iphone-17-pro' });
      return engine.call('open_preview', { path: '/project/' + wrapper, root: '/project', preview: number });
    };
    try {
      const answer = open('light');
      if (answer.error) throw Error(answer.summary);
      bringFonts(engine);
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
        writeFileSync(join(folder, name + '-light.png'), writePng(picture));
        engine.call('set_environment', { appearance: 'dark' });
        writeFileSync(join(folder, name + '-dark.png'), writePng(engine.draw(1)));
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
  return { index, rows, syntax };
}
function screensOf(project, files) {
  const all = project.screens === 'LabItem' ? labItems(files) : project.screens;
  return all.filter(({ name }) => !onlyScreen || name === onlyScreen);
}

if (!isMainThread) {
  parentPort.on('message', async (part) => parentPort.postMessage(await draw(part)));
} else {
  const began = Date.now();
  // Each engine takes a few seconds to read a project, so a part is not too small.
  const parts = projects.flatMap((project, index) => {
    if ((onlyProject && project.name !== onlyProject) || !project.screens.length) return [];
    const step = Math.ceil(
      screensOf(project, project.screens === 'LabItem' ? filesOf(project) : {}).length / 18,
    );
    return Array.from({ length: step }, (_, from) => ({ index, from, step }));
  });
  const done = [];
  // Half the cores, so that the computer stays usable.
  const workers = Math.min(parts.length, Math.max(1, availableParallelism() >> 1), 6);
  await Promise.all(
    Array.from({ length: workers }, async () => {
      const worker = new Worker(new URL(import.meta.url), { argv: process.argv.slice(2) });
      while (parts.length) {
        const part = parts.shift();
        done.push(
          await new Promise((next, fail) => {
            worker.once('message', next);
            worker.once('error', fail);
            worker.postMessage(part);
          }),
        );
        worker.removeAllListeners('error');
      }
      await worker.terminate();
    }),
  );
  const report = projects.flatMap((project, index) => {
    const mine = done.filter((part) => part.index === index);
    if (!mine.length) return [];
    const screens = mine
      .flatMap(({ rows }) => rows)
      .sort((a, b) => a[0] - b[0])
      .map(([, row]) => row);
    return [{ project: project.name, screens, syntax: mine.find(({ syntax }) => syntax)?.syntax || [] }];
  });
  for (const { project, screens } of report) {
    const count = (key, value) => screens.filter((row) => row[key]?.split(':')[0] === value).length;
    console.log(
      project.padEnd(44),
      `${screens.length} screens:`,
      ['clean', 'near', 'gaps', 'stopped', 'blank', 'error']
        .map((grade) => `${count('grade', grade)} ${grade}`)
        .join(', '),
      `· taps ${count('tap', 'changed')} changed, ${count('tap', 'bar only')} bar only, ${count('tap', 'no change')} no change, ${count('tap', 'no control')} no control`,
    );
  }
  summary(report);
  console.log(`\n${Math.round((Date.now() - began) / 1000)} s`);
}
function summary(report) {
  mkdirSync(out, { recursive: true });
  if (!words.length && !probe)
    writeFileSync(join(out, 'instant.json'), JSON.stringify(report, null, 2) + '\n');
  // Keeps the counts in results.json, so that a later engine can be compared.
  if (process.argv.includes('--save') && !words.length && !probe) {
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
}
