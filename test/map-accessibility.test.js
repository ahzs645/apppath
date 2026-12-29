import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';

test(
  'only a map explicitly hidden by Field loses its accessible subtree and tab stops',
  {
    skip:
      !existsSync('scripts/apps/node_modules/react-native-web') &&
      'Run scripts/apps/setup.sh for the mobile renderer',
  },
  async () => {
    const entry = resolve('scripts/apps/maps.jsx');
    const requireApp = createRequire(entry);
    const { createElement } = requireApp('react');
    const { renderToStaticMarkup } = requireApp('react-dom/server');
    const { outputFiles } = await build({
      entryPoints: [entry],
      write: false,
      bundle: true,
      platform: 'node',
      format: 'cjs',
      packages: 'external',
      define: { PEACH: 'false' },
    });
    const module = {};
    runInNewContext(outputFiles[0].text, { module, require: requireApp, window: {} });
    const render = (props) => renderToStaticMarkup(createElement(module.exports.maps.Map, props));
    for (const props of [
      { accessibilityElementsHidden: true },
      { importantForAccessibility: 'no-hide-descendants' },
      { 'aria-hidden': true },
      { 'aria-hidden': 'true' },
    ]) {
      const html = render(props);
      assert.match(html, /aria-hidden="true"/);
      assert.match(html, /<div inert=""/);
    }
    for (const props of [
      {},
      { pointerEvents: 'none' },
      { importantForAccessibility: 'auto', accessibilityElementsHidden: false },
      { 'aria-hidden': false, accessibilityElementsHidden: true },
      { 'aria-hidden': 'false' },
    ])
      assert.doesNotMatch(render(props), /aria-hidden|inert/);
  },
);
