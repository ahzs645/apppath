// Validate both the tab artwork and the image adapter without loading a map.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { chromePath } from '../../src/runtimes/web.js';
import { symbols } from './symbols.js';

const out = process.env.GLYPHS_OUT || 'dist/glyphs';
mkdirSync(out, { recursive: true });
const tabs = ['safari', 'square.grid.2x2', 'bookmark', 'map'];
const catalogue = [
  'safari.fill',
  'fork.knife',
  'figure.hiking',
  'bus',
  'bolt.car.fill',
  'book',
  'figure.skiing.downhill',
  'building.2.fill',
  'wind',
  'sun.max.fill',
  'drop.fill',
  'water.waves',
  'sun.haze.fill',
  'waveform.path.ecg',
  'cloud.sun.fill',
  'trash.fill',
  'person.3.fill',
  'shield.fill',
  'figure.walk',
  'antenna.radiowaves.left.and.right',
  'car.fill',
  'pawprint.fill',
  'house.fill',
  'square.split.2x2',
  'flame.fill',
  'leaf.fill',
  'chart.bar',
  'circle.grid.3x3.fill',
  'chart.xyaxis.line',
  'cloud.rain.fill',
];
// Include conditional labels, .fill selection states, map context menus and
// the ride controls alongside all directly named symbols in the pinned app.
const required = new Set([
  ...tabs,
  ...tabs.map((n) => n + '.fill'),
  'star',
  'star.fill',
  'tray.full',
  'trash',
  'rectangle.split.1x2',
  'text.alignleft',
  'bolt.fill',
  'arrow.triangle.2.circlepath',
  'arrow.counterclockwise',
  'hand.raised.fill',
]);
const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile/src');
if (existsSync(root)) {
  for (const file of readdirSync(root, { recursive: true })) {
    if (!/\.tsx?$/.test(file)) continue;
    const source = readFileSync(resolve(root, file), 'utf8');
    const names = /(?:\bios\s*:\s*|\b(?:systemImage|systemName)\s*=\s*)(?:\{\s*)?["']([a-z0-9._]+)["']/g;
    for (const [, name] of source.matchAll(names)) required.add(name);
  }
}
const known = [...new Set([...Object.keys(symbols).flatMap((n) => [n, n + '.fill']), ...required])].sort();
const titles = JSON.parse(readFileSync('scripts/apps/pgmaps/catalogue.json', 'utf8')).map(([, name]) => name);
assert.equal(titles.length, catalogue.length);
const bundle = await build({
  stdin: {
    loader: 'jsx',
    resolveDir: resolve('scripts/apps'),
    contents: [
      "import React from 'react';",
      "import {createRoot} from 'react-dom/client';",
      "import {flushSync} from 'react-dom';",
      "import {Glyph,glyphSource} from './controls/glyphs.jsx';",
      'globalThis.glyphSource=glyphSource;',
      'globalThis.renderTabs=names=>{',
      '  const root=createRoot(document.querySelector("header"));',
      '  flushSync(()=>root.render([false,true].map(active=>',
      '    names.map(name=><span key={name+active} data-active={active}><Glyph name={name} active={active}/></span>)',
      '  )));',
      '};',
    ].join('\n'),
  },
  write: false,
  bundle: true,
  define: { 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  const page = await browser.newPage({ viewport: { width: 824, height: 304 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(
    '<style>' +
      [
        'body{margin:0;padding:20px;background:#edf0f4;color:#1d2025;font:11px system-ui}',
        'h1,h2{font-size:16px;font-weight:650;margin:0 0 12px 3px}h2{margin-top:26px}',
        'header,section{display:grid;grid-template-columns:repeat(8,1fr);overflow:hidden;border-radius:22px;background:white}',
        'section{grid-template-columns:repeat(6,1fr);padding:10px 0}',
        'header span{display:grid;place-items:center;height:62px}',
        'header [data-active=true]{background:#e1e4ed;color:#0e6fdd}',
        'figure{display:grid;place-items:center;margin:10px 0;gap:6px;text-align:center}',
        'figure img{height:34px;width:34px;}',
        'figcaption{width:122px;text-wrap:balance;overflow-wrap:anywhere;color:#414b59}',
        'section#catalogue img{padding:9px;background:#1964c9;border-radius:13px;width:27px;height:27px}',
        'section#catalogue figure:nth-child(3n+2) img{background:#148054}',
        'section#catalogue figure:nth-child(3n+3) img{background:#d65619}',
      ].join('\n') +
      '</style><h1>PGMaps tabs · Default and selected</h1><header></header><h2>Map catalogue</h2><section id="catalogue"></section><h2>Controls and other symbols</h2><section id="controls"></section>',
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const data = await page.evaluate(
    async ({ tabs, catalogue, known, titles }) => {
      window.renderTabs(tabs);
      if (window.glyphSource('__proto__') || window.glyphSource('unknown'))
        throw Error('Unknown name shadowed the fallback');
      const nodes = [...document.querySelectorAll('header svg')];
      const controls = known.filter((n) => !catalogue.includes(n) && window.glyphSource(n));
      const records = {};
      const unique = new Set();
      for (const name of [...catalogue, ...controls]) {
        const source = window.glyphSource(name);
        if (!source || source.includes('NaN')) throw Error('Unresolved symbol ' + name);
        const isCatalogue = catalogue.includes(name);
        const target = document.getElementById(isCatalogue ? 'catalogue' : 'controls');
        const figure = document.createElement('figure');
        const img = new Image();
        const display = source.replaceAll('currentColor', isCatalogue ? 'white' : '#23242a');
        img.src = 'data:image/svg+xml,' + encodeURIComponent(display);
        const caption = document.createElement('figcaption');
        caption.innerText = isCatalogue ? titles[catalogue.indexOf(name)] : name.replaceAll('.', ' ');
        caption.title = name;
        figure.append(img, caption);
        target.append(figure);
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 84;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 84, 84);
        const pixels = ctx.getImageData(0, 0, 84, 84).data;
        let ink = 0,
          edges = 0;
        for (let i = 3; i < pixels.length; i += 4) {
          const n = Math.floor(i / 4),
            x = n % 84,
            y = Math.floor(n / 84);
          ink += pixels[i] / 255;
          if (!x || !y || x === 83 || y === 83) edges += pixels[i] / 255;
        }
        if (isCatalogue) unique.add(canvas.toDataURL());
        records[name] = { pixels: Math.round(ink), edges: Math.round(edges) };
      }
      return { unique: unique.size, records, tabs: nodes.map((node) => node.dataset.symbol) };
    },
    { tabs, catalogue, known, titles },
  );
  writeFileSync(out + '/results.json', JSON.stringify(data, null, 2));
  await page.screenshot({ path: out + '/symbols.png', fullPage: true });
  assert.deepEqual(errors, []);
  assert.equal(data.unique, 30);
  assert.deepEqual(
    [...required].filter((n) => !data.records[n]),
    [],
  );
  assert.deepEqual(data.tabs, [...tabs, ...tabs.map((t) => t + '.fill')]);
  for (const [key, r] of Object.entries(data.records)) {
    assert.ok(r.pixels > 155 && r.pixels < 5500, key + ' area ' + r.pixels);
    assert.ok(r.edges < 1, key + ' clipped');
  }
  for (const name of tabs) {
    assert.ok(data.records[name + '.fill'].pixels > data.records[name].pixels, name + ' filled state');
  }
  console.log(
    'OK',
    data.unique,
    'distinct catalogue images,',
    data.tabs.length,
    'tab states,',
    Object.keys(data.records).length,
    'rasterized symbols',
  );
} finally {
  await browser.close();
}
