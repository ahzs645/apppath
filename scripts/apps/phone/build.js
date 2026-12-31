// The whole phone and its Controls app, as files beside the other pages of the lab.
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
export const phoneFiles = ['index.html', 'controls.html', 'phone.css'];

export async function buildPhone(site, iconData) {
  const out = site + '/lab/phone';
  mkdirSync(out, { recursive: true });
  for (const file of phoneFiles) copyFileSync(root + file, out + '/' + file);
  await build({
    entryPoints: { phone: root + 'main.jsx', controls: root + 'controls.jsx' },
    outdir: out,
    bundle: true,
    minify: true,
    format: 'esm',
    target: 'es2022',
    jsx: 'automatic',
    loader: { '.css': 'text' },
    define: {
      global: 'globalThis',
      PEACH: 'false',
      ICON_DATA: JSON.stringify(iconData),
      'process.env.NODE_ENV': '"production"',
    },
  });
}
