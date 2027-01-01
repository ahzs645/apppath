// The whole phone and its Controls app, as files beside the other pages of the lab.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkout } from '../checkout.js';

const root = fileURLToPath(new URL('.', import.meta.url));
export const phoneFiles = ['index.html', 'controls.html', 'phone.css'];

// The icon that each app gives to iOS. They are in the app's history, so a checkout of only some
// folders has them too. They are not in this repository.
const icons = {
  pgmaps: 'apps/mobile/assets/icon.png',
  tcger: 'mobile-apps/ios/TCGer/TCGer/Assets.xcassets/AppIcon.appiconset/app-icon-1024.png',
};
const readIcon = (app) =>
  execFileSync('git', ['-C', checkout(app), 'show', 'HEAD:' + icons[app]], { maxBuffer: 1 << 24 });

export async function buildPhone(site, iconData) {
  const out = site + '/lab/phone';
  mkdirSync(out, { recursive: true });
  for (const file of phoneFiles) copyFileSync(root + file, out + '/' + file);
  mkdirSync(out + '/icons', { recursive: true });
  for (const app of Object.keys(icons)) writeFileSync(`${out}/icons/${app}.png`, readIcon(app));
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
