import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { portable } from './reviews.js';

export async function bundle() {
  const { outputFiles } = await build({
    entryPoints: ['src/web/main.jsx'],
    bundle: true,
    minify: true,
    write: false,
    jsx: 'automatic',
    target: 'es2022',
    legalComments: 'none',
  });
  const css = await readFile('src/web/style.css', 'utf8');
  const font = await readFile(
    fileURLToPath(import.meta.resolve('ui-journey-review/mona-sans.woff2')),
    'base64',
  );
  const licenses = [
    'examples/LICENSE',
    'scripts/MONA-LICENSE.txt',
    ...['ui-journey-review', 'react', 'react-dom', 'scheduler', 'lucide-react', 'fflate'].map(
      (n) => 'node_modules/' + n + '/LICENSE',
    ),
  ];
  const notices = await Promise.all(licenses.map((path) => readFile(path, 'utf8')));
  return (reviews, options = {}) => {
    const data = JSON.stringify({ reviews: reviews.map(portable), ...options }).replaceAll('<', '\\u003c');
    return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>AppPath · Journey review</title><link rel="icon" href="data:,">
<style>@font-face{font-family:'Mona Sans';font-weight:200 900;src:url(data:font/woff2;base64,${font}) format('woff2')}${css}</style>
<!--${notices.join('\n').replaceAll('--', '–')}-->
</head><body><div id="root"></div>
<script type="application/json" id="data">${data}</script>
<script id="client">${outputFiles[0].text.replaceAll(/<\/script/gi, '<\\/script')}</script>
</body></html>`;
  };
}
