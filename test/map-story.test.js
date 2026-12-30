import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { transformSync } from 'esbuild';
import { browserStoryMap, installStoryMap } from '../scripts/apps/pgmaps/story-loader.js';

const root = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps/apps/mobile');
const stage = join(root, 'src/components/native/StoryStage.tsx');
const apps = createRequire(new URL('../scripts/apps/package.json', import.meta.url));
const installed =
  existsSync(stage) && existsSync(new URL('../scripts/apps/node_modules/react-native-web', import.meta.url));

test('only the single hidden story article at the pinned PGMaps path is eligible', () => {
  const article = `testID="story-article"
          accessibilityElementsHidden={mapOnly}
          pointerEvents={mapOnly ? 'none' : 'auto'}
          style={[`;
  const adapted = browserStoryMap(article);
  assert.equal(adapted.replace('inert={mapOnly}\n          ', ''), article);
  for (const changed of [article + article, adapted, article.replace('none', 'box-none')]) {
    assert.throws(() => browserStoryMap(changed), /Check PGMaps story article/);
  }
  installStoryMap(
    {
      onLoad({ filter }, read) {
        assert(filter.test(stage));
        assert.equal(read({ path: '/other/src/components/native/StoryStage.tsx' }), undefined);
      },
    },
    root,
  );
});

// Render the actual pinned article props through the installed React Native
// Web View. A swallowed inert prop would make the chapter intercept taps again.
test(
  'Full map keeps the article mounted and inert until Story is restored',
  {
    skip: !installed && 'Run scripts/apps/setup.sh to install PGMaps and React Native Web',
  },
  () => {
    const original = readFileSync(stage, 'utf8');
    let adapted;
    installStoryMap(
      {
        onLoad(_, read) {
          adapted = read({ path: stage }).contents;
        },
      },
      root,
    );
    assert.equal(adapted.replace('          inert={mapOnly}\n', ''), original);
    const { View } = apps('react-native-web');
    const { renderToStaticMarkup } = apps('react-dom/server');
    function render(source) {
      const props = source.match(/<View\s+(testID="story-article"[^>]+?)\s+style=\{/)[1];
      const { code } = transformSync(
        `module.exports = mapOnly => <View ${props}>
      <View testID="story-chapter-3" pointerEvents="auto" />
    </View>`,
        { loader: 'tsx', jsx: 'automatic', format: 'cjs' },
      );
      const module = {};
      compileFunction(code, ['require', 'module', 'View'])(apps, module, View);
      return (mapOnly) => renderToStaticMarkup(module.exports(mapOnly));
    }
    const before = render(original);
    const after = render(adapted);
    const fullMap = after(true);
    assert.match(fullMap, /^<div [^>]*\binert=""[^>]*>/);
    assert.match(fullMap, /data-testid="story-chapter-3"/);
    assert.equal(fullMap.replace(' inert=""', ''), before(true));
    assert.equal(after(false), before(false));
    assert.doesNotMatch(after(false), /\binert=/);
  },
);
