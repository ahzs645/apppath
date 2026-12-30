// Every JSX element in the app bundles carries its place in the source, so the
// viewer can open the code behind something on the phone. esbuild's
// development JSX adds { fileName, lineNumber, columnNumber }. This shortens it
// to "apps/mobile/src/App.tsx:12" and leaves the elements themselves alone.
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

// A loader may add or change lines. Find the same text nearby in the original.
export function originalLine(original, changed, line) {
  if (original[line - 1] === changed[line - 1]) return line;
  const nearest = (text) => {
    let best;
    original.forEach((candidate, i) => {
      if (candidate.trim() === text && (best === undefined || Math.abs(i + 1 - line) < Math.abs(best - line)))
        best = i + 1;
    });
    return best;
  };
  // A line which the loader wrote has no original. Use the one above it.
  for (let i = line; i > 0; i--) {
    const text = changed[i - 1]?.trim();
    const found = text && text.length > 3 && nearest(text);
    if (found) return found;
  }
  return 1;
}

const place = /\{\s*fileName:\s*"((?:[^"\\]|\\.)+)",\s*lineNumber:\s*(\d+),\s*columnNumber:\s*\d+\s*\}/g;

export function traceSources({ options, repo, fieldReader }) {
  const changed = new Map();
  options.jsxDev = true;
  options.external = [...options.external, 'react/jsx-dev-runtime'];
  options.plugins = options.plugins.map((plugin) => ({
    ...plugin,
    setup: (build) =>
      plugin.setup({
        ...build,
        onLoad: (filter, load) =>
          build.onLoad(filter, async (args) => {
            const result = await load(args);
            if (typeof result?.contents === 'string' && /\.[jt]sx$/.test(args.path))
              changed.set(args.path, result.contents.split('\n'));
            return result;
          }),
      }),
  }));
  const originals = new Map();
  function locate(name, line) {
    const path = resolve(name);
    const text = changed.get(path);
    if (text) {
      if (!originals.has(path)) originals.set(path, readFileSync(path, 'utf8').split('\n'));
      line = originalLine(originals.get(path), text, line);
    }
    for (const [prefix, root] of [
      ['', repo],
      // Newer files staged beside the pinned checkout, and AppPath's own.
      ['newer/', fieldReader],
      ['apppath/', process.cwd()],
    ]) {
      const local = relative(root, path);
      if (!local.startsWith('..')) return prefix + local + ':' + line;
    }
    return name + ':' + line;
  }
  return {
    locate,
    shorten: (code) =>
      code.replace(place, (_, name, line) => JSON.stringify(locate(JSON.parse(`"${name}"`), Number(line)))),
  };
}
