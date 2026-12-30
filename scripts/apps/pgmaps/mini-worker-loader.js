import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Inline the dedicated worker as source. It can run from a downloaded
// review or a subpath and never needs a second script origin.
export function installMiniWorker(b, repo) {
  b.onResolve({ filter: /^apppath-mini-worker-source$/ }, () => ({
    path: 'mini-worker',
    namespace: 'apppath-reader',
  }));
  b.onLoad({ filter: /^mini-worker$/, namespace: 'apppath-reader' }, async () => {
    const { outputFiles } = await build({
      entryPoints: [fileURLToPath(new URL('./mini-worker-entry.js', import.meta.url))],
      alias: { 'apppath-mini-reader': join(repo, 'src/lib/mapApps/miniApp.ts') },
      nodePaths: [fileURLToPath(new URL('../node_modules', import.meta.url))],
      platform: 'browser',
      format: 'iife',
      bundle: true,
      minify: true,
      legalComments: 'eof',
      write: false,
    });
    return { contents: outputFiles[0].text, loader: 'text' };
  });
}
