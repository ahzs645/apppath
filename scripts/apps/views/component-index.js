// Lists the components in the source of each app: the file and lines of each,
// and which others it uses. The viewer looks up what a place on the screen
// belongs to. Run this again after changing a pinned app:
//   node scripts/apps/views/component-index.js
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// The code is formatted by a tool, so what starts at the margin ends there.
export function readTsx(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, i) => {
    const match = line.match(
      /^(?:export )?(?:default )?(?:async )?(?:function|const|class) ([A-Z][A-Za-z0-9]*)\b(?!.*[^=]=\s*[\d'"`[{])/,
    );
    if (!match || /^[A-Z0-9_]+$/.test(match[1])) return;
    let end = i;
    if (!/;\s*$/.test(line)) while (end < lines.length - 1 && !/^[})\]]/.test(lines[end + 1])) end++;
    const body = lines.slice(i, end + 1).join('\n');
    // A component has elements in it.
    if (/<[A-Za-z][\w.]*[\s/>]/.test(body.slice(line.length)))
      found.push([match[1], i + 1, Math.min(lines.length, end + 2), body, /<([A-Z][A-Za-z0-9]*)\b/g]);
  });
  return found;
}
export function readSwift(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((line, i) => {
    const match = line.match(
      /^(\s*)(?:(?:private|fileprivate|public|internal) )?struct (\w+)(?:<.*>)?\s*:.*\b(?:View|ViewModifier|ButtonStyle)\b/,
    );
    if (!match) return;
    const closes = match[1] + '}';
    let end = i;
    while (end < lines.length - 1 && lines[end] !== closes) end++;
    found.push([
      match[2],
      i + 1,
      end + 1,
      lines.slice(i + 1, end).join('\n'),
      /(?<![.\w])([A-Z]\w+)(?=\s*[({])/g,
    ]);
  });
  return found;
}

function index(roots, type, read) {
  const files = {};
  const names = new Set();
  for (const [prefix, folder, base] of roots) {
    if (!existsSync(folder)) continue;
    for (const name of readdirSync(folder, { recursive: true }).sort()) {
      if (!type.test(name) || /(?:^|\/)(?:node_modules|build|dist|__tests__)\/|\.test\.|Tests?\//.test(name))
        continue;
      const list = read(readFileSync(join(folder, name), 'utf8'));
      if (!list.length) continue;
      files[prefix + base + name] = list;
      for (const [component] of list) names.add(component);
    }
  }
  return Object.fromEntries(
    Object.entries(files).map(([file, list]) => [
      file,
      list.map(([name, from, to, body, uses]) => [
        name,
        from,
        to,
        [...new Set([...body.matchAll(uses)].map(([, used]) => used))].filter(
          (used) => used !== name && names.has(used),
        ),
      ]),
    ]),
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mobile = resolve(process.env.MOBILE_SOURCES || '.sources/mobile');
  const newer = resolve('.sources/field-update');
  const source = 'apps/mobile/src/';
  const list = {
    pgmaps: index(
      [
        ['', join(mobile, 'pgmaps', source), source],
        ['newer/', join(newer, source), source],
      ],
      /\.tsx$/,
      readTsx,
    ),
    tcger: index([['', join(mobile, 'tcger/mobile-apps/ios/TCGer/TCGer'), 'TCGer/']], /\.swift$/, readSwift),
  };
  writeFileSync(
    new URL('components.json', import.meta.url),
    JSON.stringify(list).replaceAll(']]],"', ']]],\n"') + '\n',
  );
  for (const [app, files] of Object.entries(list))
    console.log(app, Object.values(files).flat().length, 'components in', Object.keys(files).length, 'files');
}
