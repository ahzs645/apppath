// Every widget on the whole phone: each size and look, its choices, and the app and
// screen that a tap opens. npm run test:widgets, or with words from a name after --.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { checkWidgets, sayReport } from './widgets/check.js';
import { localWidgets } from './widgets/pack.js';

const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const out = process.env.WIDGETS_OUT || 'dist/widgets';
const started = Date.now();
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader'],
});
// A widget with two mistakes. If the checks let these pass, they are worth nothing.
async function wrong() {
  const { sources } = JSON.parse(localWidgets());
  const file = 'TCGer/BinderWidget.swift';
  const text = sources[file];
  sources[file] = text
    .replace('Text("unique cards")', 'NoSuchView()')
    .replaceAll('"tcger://binder', '"tcger://nowhere');
  assert.notEqual(sources[file], text);
  const { rows } = await checkWidgets(browser, base, {
    name: 'binder',
    sources: JSON.stringify({ sources }),
  });
  const said = rows[0].checks.map(({ problem }) => problem).join();
  assert.match(said, /NoSuchView/);
  assert.match(said, /knows no screen/);
}
try {
  const [{ picture, ...report }] = await Promise.all([
    checkWidgets(browser, base, { name: process.argv.slice(2).join(' ') }),
    wrong(),
  ]);
  mkdirSync(out, { recursive: true });
  writeFileSync(out + '/widgets.png', picture);
  writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
  console.log(sayReport(report));
  console.log(`\nThe pictures are in ${out}/widgets.png. ${Math.round((Date.now() - started) / 1000)} s`);
  process.exitCode = report.failed ? 1 : 0;
} finally {
  await browser.close();
}
