// TCGer's Swift source, read from TCGer's own repository on GitHub. This site
// holds only the list of files and AppPath's sample screens. The newest release
// of TCGer comes first. Without one, or if it cannot be drawn, the page uses the
// commit that this site was tested with.
const store = 'apppath-tcger-swift';

const get = async (url, ms = 20000) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(ms),
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) throw Error('GitHub answered ' + response.status);
  return response;
};

// A version is the same for all phones and visits, so it is kept once read.
// The page that compares two versions keeps its answers here too.
export async function kept(key, read) {
  const cache = await globalThis.caches?.open(store).catch(() => undefined);
  const url = new URL('../instant/' + encodeURIComponent(key), location.href);
  const old = await cache?.match(url);
  if (old) return old.json();
  const value = await read?.();
  if (value === undefined) return undefined;
  await cache?.put(url, new Response(JSON.stringify(value))).catch(() => {});
  return value;
}

export async function newestRelease({ repo }) {
  const minutes = Math.floor(Date.now() / 600_000);
  // GitHub answers 60 such questions an hour, so one answer lasts ten minutes.
  const key = 'apppath-tcger-release';
  try {
    const saved = JSON.parse(sessionStorage.getItem(key));
    if (saved?.minutes === minutes) return saved.tag;
  } catch {}
  const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    signal: AbortSignal.timeout(4000),
    credentials: 'omit',
  });
  // 404 means that there is no release.
  if (!response.ok && response.status !== 404) throw Error('GitHub answered ' + response.status);
  const tag = response.ok ? (await response.json()).tag_name : null;
  try {
    sessionStorage.setItem(key, JSON.stringify({ minutes, tag }));
  } catch {}
  return tag;
}

export const wanted = (name) =>
  /\.(?:swift|svg|xcstrings|strings)$|(?:set|xcassets)\/Contents\.json$/.test(name);
// The pictures of the app are many times larger than its source, so each stays
// where it is until a screen wants it.
export const isPicture = (name) => /\.imageset\/[^/]+\.(?:png|jpe?g|pdf)$/i.test(name);
// Finds the files of a picture by the name that the code gives it. `read` brings
// the bytes of one file.
const picturesOf = (names, read) => (name) => {
  const folder = '/' + name.split('/').at(-1) + '.imageset/';
  const files = names.filter((file) => file.includes(folder));
  if (!files.length) return undefined;
  const about = files[0].slice(0, files[0].lastIndexOf('/')) + '/Contents.json';
  return async () =>
    Object.fromEntries(
      await Promise.all([about, ...files].map(async (file) => ['TCGer/' + file, await read(file)])),
    );
};
const bytesOf = async (response) => new Uint8Array(await (await response).arrayBuffer());
const escaped = (name) => name.split('/').map(encodeURIComponent).join('/');
const folderOf = ({ repo, path }, commit) => `https://raw.githubusercontent.com/${repo}/${commit}/${path}/`;

// The text of some files of one commit, by the names that the engine uses.
export async function readFiles(list, commit, names, told = () => {}) {
  const waiting = [...names],
    found = {};
  let done = 0;
  await Promise.all(
    Array.from({ length: 24 }, async () => {
      for (let name; (name = waiting.pop());) {
        found['TCGer/' + name] = await (await get(folderOf(list, commit) + escaped(name))).text();
        told(++done, names.length);
      }
    }),
  );
  return found;
}

const commitOf = async ({ repo }, tag) =>
  (await (await get(`https://api.github.com/repos/${repo}/commits/${encodeURIComponent(tag)}`)).json()).sha;

// The files of one commit, or of the tested one.
export async function readVersion(list, at = list.commit, told) {
  const { repo, path, commit, files } = list;
  let names = files;
  return kept(at, async () => {
    if (at !== commit) {
      const { tree, truncated } = await (
        await get(`https://api.github.com/repos/${repo}/git/trees/${at}:${path}?recursive=1`)
      ).json();
      if (truncated) throw Error('GitHub gave only a part of the list of files');
      const all = tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path);
      names = all.filter(wanted);
      await kept('pictures-' + at, () => all.filter(isPicture));
    }
    return readFiles(list, at, names, told);
  });
}

// Each version to try, the best one first.
export async function* versions() {
  // The page around this phone can have read a version already, to compare two.
  const given = window.frameElement?.appPathSource;
  if (given) return yield given;
  // Hot reload has the last commit beside the files.
  const committed = new URLSearchParams(location.search).get('ap-code') === 'commit';
  const response = await fetch('./source.json' + (committed ? '?ap-code=commit' : ''));
  if (!response.ok) throw Error('Could not load source.json');
  const list = await response.json();
  // The hot reload server gives the files on this computer.
  if (list.sources) {
    const past = list.committed ? '&app=tcger&ap-code=commit' : '';
    const read = (file) => bytesOf(get('../hot/source?path=' + encodeURIComponent(list.path + file) + past));
    return yield {
      name: list.committed ? 'the last commit' : 'these files',
      files: list.sources,
      picture: picturesOf(list.pictures, read),
    };
  }
  const pictures = (names, at) =>
    picturesOf(names, (file) => bytesOf(get(folderOf(list, at) + escaped(file))));
  const tag = await newestRelease(list).catch(() => null);
  const page = `https://github.com/${list.repo}/`;
  if (tag)
    try {
      const at = await commitOf(list, tag);
      const files = await readVersion(list, at);
      yield {
        release: true,
        name: 'TCGer ' + tag,
        ref: tag,
        url: page + 'releases/tag/' + encodeURIComponent(tag),
        files: { ...files, ...list.own },
        picture: pictures((await kept('pictures-' + at)) || [], at),
      };
    } catch (error) {
      console.warn('TCGer ' + tag + ' could not be read', error);
    }
  const files = await readVersion(list).catch(() => {
    throw Error("Could not load TCGer's source from GitHub. Check the connection and try again.");
  });
  yield {
    name: 'TCGer ' + list.commit.slice(0, 7),
    ref: list.commit,
    url: page + 'tree/' + list.commit,
    files: { ...files, ...list.own },
    picture: pictures(list.pictures, list.commit),
  };
}
