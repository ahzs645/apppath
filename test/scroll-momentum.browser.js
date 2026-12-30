// SCROLL_ENGINE=webkit node --test test/scroll-momentum.browser.js
// Render just the pinned gallery and result table with local fixture data.
// This needs the mobile lab sources, but no maps, server or remote images.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import { chromium, webkit } from 'playwright-core';
import { chromePath } from '../src/runtimes/web.js';

const app = resolve('scripts/apps');
const source = resolve('.sources/mobile/pgmaps/apps/mobile/src');
const wk = process.env.SCROLL_ENGINE === 'webkit';

async function fixture() {
  const { outputFiles } = await build({
    write: false, bundle: true, jsx: 'automatic', format: 'iife', tsconfigRaw: {},
    define: { 'process.env.NODE_ENV': '"production"', __DEV__: 'false' },
    alias: {
      react: resolve(app, 'node_modules/react'),
      'react-dom': resolve(app, 'node_modules/react-dom'),
      'react-native-web': resolve(app, 'node_modules/react-native-web'),
    },
    plugins: [{
      name: 'local-controls',
      setup(builder) {
        builder.onResolve({ filter: /^react-native$/ }, () => ({ path: 'rn', namespace: 'fixture' }));
        builder.onResolve({
          filter: /^(react-native-safe-area-context|@expo\/ui|expo-symbols|@pgmaps\/geo-toolkit\/stories\/readableStoryColor|@\/lib\/mapApps\/table|\.\.\/outdoors\/SpecialistWorkspace|\.\.\/tools\/story|\.\/StoryFigure|\.\/storyCopy|\.\.\/\.\.\/components\/(theme|useMapMotion))$/,
        }, () => ({ path: 'ui', namespace: 'fixture' }));
        builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({
          loader: 'jsx', resolveDir: app, contents: path === 'rn' ? `
            import * as RN from 'react-native-web';
            import { AppScrollView, AppAnimatedScrollView } from './controls/scroll.jsx';
            export { View, Text, Modal, StyleSheet, Pressable, FlatList, useWindowDimensions } from 'react-native-web';
            export const ScrollView = AppScrollView;
            export const Animated = { ...RN.Animated, ScrollView: AppAnimatedScrollView };
          ` : `
            import { View } from 'react-native-web';
            export const useTheme = () => ({ label: 'black', tint: 'blue', tableHeader: 'white' });
            export const useReduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
            export const RNHostView = props => <View {...props} style={{ height: 330 }} />;
            export const StoryFigure = ({item, top}) => <div data-slide={item}
              data-near={Number.isFinite(top)} style={{height: 90}}>{item}</div>;
            export const SymbolView = () => null;
            export const SafeAreaProvider = View, SpecialistWorkspace = null, projectLink = null,
              linkGroups = null, readableStoryColor = null, nextSortDirection = null;
          `,
        }));
      },
    }],
    stdin: { loader: 'jsx', resolveDir: source, contents: `
      import { createRoot } from 'react-dom/client';
      import { useState } from 'react';
      import { StoryGallery } from './projects/StoryArticle';
      import { ResultGrid } from './features/map/ResultGrid';
      const anchor = window.anchor = { current: { field: 1, row: 0 } };
      const columns = ['Name','AA','BB','CC','DD','EE','FF'].map((label,index) =>
        ({ id: label, label, index, width: 90 }));
      const rows = Array.from({length: 24}, (_,i) => ({
        key: String(i), place: { title: 'Site '+i }, cells: ['Site '+i, 1, 2, 3, 4, 5, 6]
      }));
      function Story() {
        const [width, resize] = useState(320);
        window.resizeSlide = resize;
        return <section id="gallery" style={{width}}>
          <StoryGallery width={width} top={0} theme={{ tint: 'blue' }} items={['One','Two','Three','Four']} />
        </section>;
      }
      createRoot(document.querySelector('main')).render(<>
        <Story /><ResultGrid anchor={anchor} columns={columns} rows={rows} />
      </>);
    ` },
  });
  return outputFiles[0].text;
}

test('PGMaps gallery pages, figure preloading, grid swipes and frozen names stay in sync', {
  skip: (!existsSync(resolve(source, 'projects/StoryArticle.tsx')) ||
    !existsSync(resolve(app, 'node_modules/react-native-web'))) && 'Run scripts/apps/setup.sh first',
}, async (t) => {
  const script = await fixture();
  const browser = await (wk ? webkit : chromium).launch({
    executablePath: wk ? process.env.WEBKIT_PATH : chromePath(),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 402, height: 874 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => route.abort());
  await page.setContent('<style>body{margin:0}</style><main></main>');
  await page.addScriptTag({ content: script });
  assert.deepEqual(errors, []);
  const visible = (text) => page.getByText(text, { exact: true }).waitFor();
  const next = page.getByText('Next', { exact: true });
  await visible('1 of 4');
  await page.locator('[data-slide="Two"][data-near=true]').waitFor();
  await page.locator('[data-slide="Three"][data-near=false]').waitFor();
  await next.click();
  await visible('2 of 4');
  await page.locator('[data-slide="Three"][data-near=true]').waitFor();
  await page.evaluate(() => window.resizeSlide(356));
  await page.waitForFunction(() => {
    const page = document.querySelector('[data-slide="Two"]');
    return page.offsetWidth === 356 && Math.abs(page.getBoundingClientRect().left) <= 1;
  });
  await next.click();
  await visible('3 of 4');
  await page.getByText('Previous', { exact: true }).click();
  await visible('2 of 4');
  const grid = page.getByTestId('table-columns');
  const names = page.getByRole('button', { name: 'Sort by Name' });
  await visible('Fields 1–2 of 6');
  assert.equal(await grid.locator('span[aria-hidden=true]').count(), 3);
  const left = (await names.boundingBox()).x;
  await grid.evaluate(el => el.scroll({ left: 157, behavior: 'auto' }));
  await visible('Fields 3–4 of 6');
  assert.equal(await grid.evaluate(el => el.scrollLeft), 201);
  assert.equal(await page.evaluate(() => window.anchor.current.field), 3);
  await page.waitForFunction(x =>
    Math.abs(document.querySelector('[aria-label="Sort by Name"]').getBoundingClientRect().left - x) < 1, left);
  await page.getByTestId('table-rows').evaluate(el => { el.scrollTop = 155; });
  await page.waitForFunction(() => window.anchor.current.row > 0);
  assert.equal(await page.evaluate(() => window.anchor.current.field), 3);
  await page.getByRole('button', { name: 'Next columns' }).click();
  await visible('Fields 5–6 of 6');
  await page.waitForFunction(() => document.querySelector('[data-testid="table-columns"]').scrollLeft === 402);
  await grid.evaluate(el => el.scroll({ left: 20, behavior: 'auto' }));
  await visible('Fields 1–2 of 6');
  assert.equal(await page.evaluate(() => window.anchor.current.field), 1);
  assert.deepEqual(errors, []);
});
