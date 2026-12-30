// Shows an animation as a row of still frames, for someone who cannot watch it.
//   npm run frames -- results --tap "Search places or trails"
//   npm run frames -- results --tap "#someId" --out dist/frames/after --reduce
// It holds what CSS and Web Animations start after the tap and steps through it.
// Swift's own screens and the viewer's map draw themselves and are not held.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { isVisible } from './views/ready.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    tap: { type: 'string', multiple: true, default: [] },
    frames: { type: 'string', default: '6' },
    out: { type: 'string', default: 'dist/frames' },
    dark: { type: 'boolean', default: false },
    reduce: { type: 'boolean', default: false },
  },
});
const [id] = positionals;
const count = Math.min(12, Math.max(2, Number(values.frames) || 6));
assert(id && values.tap.length, 'Give a view and what to tap: npm run frames -- results --tap "Search"');
const base = process.env.PAGES_URL || 'http://127.0.0.1:4677/';
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const rows = await (await fetch(new URL('lab/views/catalogue.json', base))).json();
const row = rows.find((view) => view.id === id);
assert(row, 'There is no view called ' + id);

process.on('uncaughtException', (error) => {
  console.error(error.message);
  process.exit(1);
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ['--enable-unsafe-swiftshader', '--mute-audio'],
});
try {
  const page = await browser.newPage({
    viewport: { width: 402, height: 874 },
    colorScheme: values.dark ? 'dark' : 'light',
    reducedMotion: values.reduce ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(15000);
  const answer = await page.goto(new URL(row.url, base).href);
  assert(answer.ok(), row.url + ' answered ' + answer.status());
  await page.waitForFunction(
    ([source, row]) => new Function('return (' + source + ')')()(document, row) === 'ready',
    [isVisible.toString(), row],
    { timeout: 30000, polling: 200 },
  );
  const find = async (name) => {
    const exact = { name, exact: true };
    const ways = /^[#.[]/.test(name)
      ? [page.locator(name)]
      : [
          page.getByRole('button', exact),
          page.getByRole('tab', exact),
          page.getByLabel(name, { exact: true }),
          page.getByPlaceholder(name),
          page.getByText(name, { exact: true }),
        ];
    // Sheets arrive a moment after the view.
    for (const until = Date.now() + 6000; Date.now() < until; await page.waitForTimeout(150))
      for (const way of ways) for (const one of await way.all()) if (await one.isVisible()) return one;
    const names = await page.evaluate(() =>
      [...document.querySelectorAll('button,a,input,[role=button],[role=tab],[role=switch]')]
        .filter((node) => node.checkVisibility())
        .map((node) => node.getAttribute('aria-label') || node.placeholder || node.textContent.trim())
        .filter(Boolean),
    );
    throw Error(
      `Nothing on ${id} is called ${name}. There is: ${[...new Set(names)].slice(0, 30).join(', ') || 'nothing with a name'}`,
    );
  };
  // All but the last tap lead to the place.
  for (const name of values.tap.slice(0, -1)) {
    await (await find(name)).click();
    await page.waitForTimeout(900);
  }
  const last = await find(values.tap.at(-1));
  await page.waitForTimeout(600);
  await page.evaluate(() => {
    const before = new Set(document.getAnimations());
    window.heldAnimations = new Set();
    const hold = () => {
      for (const animation of document.getAnimations())
        if (!before.has(animation) && !window.heldAnimations.has(animation)) {
          const { iterations } = animation.effect.getTiming();
          if (iterations === Infinity) continue;
          animation.pause();
          window.heldAnimations.add(animation);
        }
      requestAnimationFrame(hold);
    };
    hold();
  });
  await last.click({ noWaitAfter: true });
  await page.waitForTimeout(500);
  const length = await page.evaluate(() =>
    Math.max(0, ...[...window.heldAnimations].map((one) => one.effect.getComputedTiming().endTime)),
  );
  if (!length) console.log('Nothing that can be held moved.');
  else {
    const frames = [];
    for (let i = 0; i < count; i++) {
      const time = (length * i) / (count - 1);
      const parts = await page.evaluate((time) => {
        const parts = [];
        for (const one of window.heldAnimations) {
          const { target } = one.effect;
          // Held just before its end, so that nothing is taken away early.
          one.currentTime = Math.min(time, one.effect.getComputedTiming().endTime - 0.01);
          if (!target?.isConnected) continue;
          const { x, y, width, height } = target.getBoundingClientRect();
          const { opacity } = getComputedStyle(target);
          parts.push({
            part:
              target.getAttribute('aria-label') ||
              String(target.className?.baseVal ?? target.className) ||
              target.localName,
            moves: one.animationName || one.transitionProperty || 'script',
            box: [x, y, width, height].map(Math.round),
            opacity: Number(Number(opacity).toFixed(2)),
          });
        }
        return parts;
      }, time);
      const picture = await page.screenshot({ animations: 'allow' });
      frames.push({ ms: Math.round(time), parts, picture });
    }
    const strip = await browser.newPage({ viewport: { width: count * 216 + 16, height: 480 } });
    await strip.setContent(
      '<body style="margin:8px;display:flex;gap:8px;font:12px system-ui;background:#ddd">' +
        frames
          .map(
            ({ ms, picture }) =>
              `<div>${ms} ms<img style="display:block;width:208px" src="data:image/png;base64,${picture.toString('base64')}"></div>`,
          )
          .join(''),
    );
    await strip.locator('body').screenshot({ path: join(out, 'frames.png') });
    const report = frames.map(({ ms, parts }) => ({ ms, parts }));
    writeFileSync(join(out, 'frames.json'), JSON.stringify(report, null, 2) + '\n');
    for (const { ms, parts } of report) {
      console.log(ms + ' ms');
      for (const { part, moves, box, opacity } of parts.slice(0, 8))
        console.log(
          '  ' + part.slice(0, 40) + ' · ' + moves + ' · ' + box.join(' ') + ' · opacity ' + opacity,
        );
      if (parts.length > 8) console.log('  and ' + (parts.length - 8) + ' more, in frames.json');
    }
    console.log('Picture: ' + join(out, 'frames.png'));
  }
} finally {
  await browser.close();
}
