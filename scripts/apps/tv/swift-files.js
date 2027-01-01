// The Swift files around one that you want to see, for the engine of the instant preview.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

const skipped = /^(?:\..*|node_modules|Pods|Carthage|DerivedData|build|Tests|.*UITests|.*Tests)$/;
const wanted = (name) => /\.(?:swift|pbxproj|xcstrings|strings)$/.test(name) || name === 'Contents.json';
// Its pictures go along, up to 80 MB of them.
const picture = (path) => /\.imageset\/[^/]+\.(?:png|jpe?g|pdf|svg)$/i.test(path.replaceAll('\\', '/'));
const room = 80 * 2 ** 20;
const most = 3000;

/** The folder of the project: the nearest one above with a project in it, or the file's own. */
function rootOf(file) {
  let folder = dirname(file);
  for (let at = folder; at !== dirname(at); at = dirname(at)) {
    const names = readdirSync(at);
    if (names.some((name) => name === 'Package.swift' || name.endsWith('.xcodeproj'))) return at;
    // Never further up than the repository.
    if (names.includes('.git')) return at;
  }
  return folder;
}

export function swiftAt(path) {
  const file = resolve(path);
  if (!existsSync(file) || !statSync(file).isFile()) throw Error(`There is no file ${file}`);
  const root = rootOf(file);
  const list = [];
  const visit = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      if (skipped.test(entry.name)) continue;
      const at = join(folder, entry.name);
      if (entry.isDirectory()) visit(at);
      else if (entry.isFile() && (wanted(entry.name) || picture(at))) list.push(at);
      if (list.length > most) throw Error(`${root} has more than ${most} files. Choose a smaller project.`);
    }
  };
  visit(root);
  const name = (at) => relative(root, at).replaceAll('\\', '/');
  return {
    root,
    name: basename(file),
    wanted: (at) => wanted(basename(at)) || picture(at),
    read() {
      const files = {};
      const pictures = {};
      let used = 0;
      for (const at of list.filter(existsSync)) {
        if (!picture(at)) files[name(at)] = readFileSync(at, 'utf8');
        else if ((used += statSync(at).size) < room) pictures[name(at)] = readFileSync(at, 'base64');
      }
      return JSON.stringify({ open: name(file), files, pictures });
    },
  };
}
