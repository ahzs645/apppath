// Lists the words on TCGer's Swift screens with the lines they come from. A
// compiled Swift app cannot name the code behind a view, so the viewer looks
// up what the view says. Run this again after changing the pinned app:
//   node scripts/apps/views/swift-index.js
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'tcger');
const roots = [
  ['', repo, join(repo, 'mobile-apps/ios/TCGer/TCGer')],
  // The sample's own cards and prices.
  ['apppath/', process.cwd(), resolve('scripts/apps/ios')],
];
// Names of symbols, assets and settings are not words on the screen.
const internal =
  /(?:systemName|systemImage|named|forKey|identifier|Identifier|decorative|reuse|URL\(string|format|hex|category|subsystem|queue|print|logger[.\w]*|fatalError|path|key|icon|symbol|image)\s*[:(]\s*$/i;

const files = [];
const words = {};
for (const [prefix, root, folder] of roots)
  for (const name of readdirSync(folder, { recursive: true }).sort()) {
    if (!name.endsWith('.swift') || /Tests?\//.test(name)) continue;
    const path = join(folder, name);
    const found = [];
    readFileSync(path, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (/^\s*\/\//.test(line)) return;
        for (const match of line.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
          const text = match[1];
          if (internal.test(line.slice(0, match.index)) || !/[A-Z]|\w\s\w/.test(text) || text.length < 2)
            continue;
          if (/^[\w.]+[./_][\w./]+$|^https?:/.test(text)) continue;
          found.push([text, i + 1]);
        }
      });
    if (!found.length) continue;
    const file = files.push(prefix + relative(root, path)) - 1;
    for (const [text, line] of found) (words[text] ??= []).push([file, line]);
  }
const ordered = Object.fromEntries(Object.entries(words).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(
  new URL('swift-words.json', import.meta.url),
  JSON.stringify({ files, words: ordered }).replaceAll(']],"', ']],\n"') + '\n',
);
console.log(files.length, 'files,', Object.keys(words).length, 'texts');
