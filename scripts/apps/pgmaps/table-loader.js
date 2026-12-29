import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// GL JS can resolve the first crop in the same React batch as Field's
// resting sheet measurement. That measurement clears the provisional
// bounds, so the effect would see undefined both before and after. Watch
// the committed rest position too, keeping Field's !bounds guard so an
// existing extent survives a rotation or a return from a table row.
export function browserTableBounds(source) {
  const effect = `if (isTable && !bounds) capture()
  }, [isTable, bounds, capture, context])`;
  if (source.split(effect).length !== 2) throw Error('Check PGMaps table bounds effect');
  return source.replace(effect, effect.replace('capture, context]', 'capture, context, rest]'));
}

export function installTableBounds(build, root) {
  build.onLoad({ filter: /\/maps\/useMapPresentation\.ts$/ }, ({ path }) => {
    if (path !== join(root, 'src/maps/useMapPresentation.ts')) return;
    return { contents: browserTableBounds(readFileSync(path, 'utf8')), loader: 'ts' };
  });
}
