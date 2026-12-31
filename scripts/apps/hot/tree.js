// Watch a folder and everything below it, also after an editor replaces a file.
// Node on Linux watches each file by itself in a recursive watch. Saving a new
// file over the old one, as Android Studio and Vim can do, ends that without an
// error. Watching the folders keeps every later save.
import { readdirSync, watch } from 'node:fs';
import { join, relative, sep } from 'node:path';

export function watchTree(root, changed, { persistent = true, ignored, platform = process.platform } = {}) {
  const tell = (path) => changed(path?.split(sep).join('/'));
  const skip = (name) => name.startsWith('.') || !!ignored?.has(name);
  const inside = (folder) => {
    if (folder.split(sep).some(skip)) return;
    let entries = [];
    try {
      entries = readdirSync(join(root, folder), { withFileTypes: true });
    } catch {
      // A file, or a folder that is already gone.
    }
    for (const entry of entries) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) inside(path);
      else if (entry.isFile() && !skip(entry.name)) tell(path);
    }
  };
  if (platform !== 'linux') {
    const watcher = watch(root, { recursive: true, persistent }, (kind, path) => {
      tell(path);
      // A Mac names only the folder when one arrives with files in it.
      if (kind === 'rename' && path) inside(path);
    });
    watcher.on('error', () => tell());
    return () => watcher.close();
  }
  const folders = new Map();
  function forget(folder) {
    for (const [path, watcher] of folders) {
      if (path !== folder && !path.startsWith(folder + sep)) continue;
      watcher.close();
      folders.delete(path);
    }
  }
  // Files can arrive with a new folder, before anything watches it.
  function add(folder, fresh) {
    if (folders.has(folder)) return;
    let entries;
    try {
      const watcher = watch(folder, { persistent }, (kind, name) => {
        if (!name) return tell();
        const path = join(folder, name);
        if (kind === 'rename') {
          // A folder with the same name can be another one now.
          forget(path);
          if (!skip(name)) add(path, true);
        }
        tell(relative(root, path));
      });
      watcher.on('error', () => forget(folder));
      folders.set(folder, watcher);
      entries = readdirSync(folder, { withFileTypes: true });
    } catch (error) {
      forget(folder);
      if (folder === root) throw error;
      // A file, or a folder that is already gone, is not a problem.
      if (!['ENOTDIR', 'ENOENT'].includes(error.code)) console.error('Not watching', folder, error.code);
      return;
    }
    for (const entry of entries) {
      const path = join(folder, entry.name);
      if (entry.isDirectory() && !skip(entry.name)) add(path, fresh);
      else if (fresh && entry.isFile()) tell(relative(root, path));
    }
  }
  add(root, false);
  return () => forget(root);
}
