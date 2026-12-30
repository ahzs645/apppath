// The playground: an editor whose React Native code runs in the phone beside
// it. Everything is bundled here, so editing needs no package server.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

export async function buildPlayground(site, iconData) {
  const out = site + '/lab/playground';
  mkdirSync(out, { recursive: true });
  for (const file of ['index.html', 'preview.html', 'playground.css'])
    copyFileSync(root + file, out + '/' + file);
  const options = { bundle: true, metafile: true, target: 'es2022', minify: true, jsx: 'automatic' };
  const editor = await build({
    ...options,
    entryPoints: [root + 'editor.js'],
    format: 'esm',
    outfile: out + '/editor.js',
  });
  const preview = await build({
    ...options,
    entryPoints: [root + 'preview.jsx'],
    format: 'iife',
    outfile: out + '/preview.js',
    // React Refresh does nothing in a production build of React.
    define: {
      global: 'globalThis',
      PEACH: 'false',
      ICON_DATA: JSON.stringify(iconData),
      'process.env.NODE_ENV': '"development"',
    },
  });
  // The packages inside, so the site can carry their licences.
  const inputs = Object.keys({ ...editor.metafile.inputs, ...preview.metafile.inputs });
  return inputs.flatMap((path) => path.match(/.*node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] ?? []);
}
