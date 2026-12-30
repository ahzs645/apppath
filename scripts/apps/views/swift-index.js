// Lists the words on TCGer's Swift screens with the lines they come from. A
// compiled Swift app cannot name the code behind a view, so the viewer looks
// up what the view says. The same goes for its Android screens in Kotlin. Run
// this again after changing a pinned app:
//   node scripts/apps/views/swift-index.js
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'tcger');
const swift = [
  ['', repo, join(repo, 'mobile-apps/ios/TCGer/TCGer')],
  // The sample's own cards and prices.
  ['apppath/', process.cwd(), resolve('scripts/apps/ios')],
];
const android = resolve(process.env.TCGER_ANDROID || '.sources/tcger-android');
const kotlin = [
  ['', android, join(android, 'mobile-apps/android/app/src/main')],
  ['apppath/', process.cwd(), resolve('scripts/apps/android-ui/src/preview')],
];
// Names of symbols, assets and settings are not words on the screen.
const internal =
  /(?:systemName|systemImage|named|forKey|identifier|Identifier|decorative|reuse|URL\(string|format|hex|category|subsystem|queue|print|logger[.\w]*|fatalError|path|key|icon|symbol|image)\s*[:(]\s*$/i;

function index(roots, type, output) {
  const files = [];
  const words = {};
  for (const [prefix, root, folder] of roots)
    for (const name of readdirSync(folder, { recursive: true }).sort()) {
      if (!type.test(name) || /Tests?\//.test(name)) continue;
      const path = join(folder, name);
      const found = [];
      readFileSync(path, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/^\s*\/\//.test(line)) return;
          // Android keeps some of its words in a list of their own.
          const listed = line.match(/<string [^>]*>([^<]+)</);
          for (const match of listed ? [listed] : line.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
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
    new URL(output, import.meta.url),
    JSON.stringify({ files, words: ordered }).replaceAll(']],"', ']],\n"') + '\n',
  );
  console.log(output, files.length, 'files,', Object.keys(words).length, 'texts');
}
index(swift, /\.swift$/, 'swift-words.json');
if (existsSync(android)) index(kotlin, /\.kt$|values\/strings\.xml$/, 'kotlin-words.json');
