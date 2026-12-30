import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Field keeps the article mounted for measurement and scroll restoration
// in Full map. In a browser, a chapter can re-enable its own pointer events
// below a pointer-events:none parent and intercept Retry or the divider.
// Inert also keeps keyboard focus out until the reader returns to Story.
export function browserStoryMap(source) {
  const article = `testID="story-article"
          accessibilityElementsHidden={mapOnly}
          pointerEvents={mapOnly ? 'none' : 'auto'}
          style={[`;
  if (source.split(article).length !== 2) throw Error('Check PGMaps story article visibility');
  return source.replace(article, article.replace('style={[', 'inert={mapOnly}\n          style={['));
}

export function installStoryMap(build, root) {
  build.onLoad({ filter: /\/components\/native\/StoryStage\.tsx$/ }, ({ path }) => {
    if (path !== join(root, 'src/components/native/StoryStage.tsx')) return;
    return { contents: browserStoryMap(readFileSync(path, 'utf8')), loader: 'tsx' };
  });
}
