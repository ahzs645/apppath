// Open source apps for the TV and the watch. Their files are read from GitHub, one version of
// each, and drawn. Nothing of them is in this repository. `npm run tv:samples` lists the files
// again after a change here.
import lists from './samples.json' with { type: 'json' };

/** `show` is what its app opens with. `arguments` are the app's own, for sample data. */
export const samples = {
  wodrounds: {
    name: 'WODrounds',
    icon: ['timer', 'ff9f0a', 'c93400'],
    about: 'A workout timer',
    repo: 'JarlLyng/WODrounds',
    commit: 'df00eeb9c90192b302df2594c3cef9bff4cd11f3',
    licence: 'MIT',
    tv: { folders: ['Shared', 'WODrounds'], show: 'ContentView()' },
    watch: { folders: ['Shared', 'WODroundsWatch'], show: 'WatchContentView()' },
    // Its colours and sizes, in the version that the app asks for.
    packages: [
      {
        repo: 'JarlLyng/iamjarl-design',
        commit: '127e1841a7a724f689d53cc7776bf421bab90e49',
        folders: ['Sources'],
      },
    ],
    lacks: 'sound, Health and the iPhone',
  },
  tvfocus: {
    name: 'TVFocusKit',
    icon: ['film.stack', '5e9bff', '1d3fb5'],
    about: 'Shelves of a media app',
    repo: 'CreatureSurvive/TVFocusKit',
    commit: '4d1c8981a215b40cc583ae8707bfe200752c5634',
    licence: 'MIT',
    tv: { folders: ['Example/TVFocusDemo', 'Sources/TVFocusKit'], show: 'ShowcaseView()' },
    lacks: 'its own focus code. AppPath moves the focus',
  },
  swiftuikit: {
    name: 'SwiftUI-Kit',
    title: 'SwiftUI Kit',
    icon: ['square.grid.2x2.fill', '5ac8fa', '0a4fa8'],
    about: 'Most controls of SwiftUI in lists',
    repo: 'jordansinger/SwiftUI-Kit',
    commit: '1211aa6b1aee07a3860e4f45d5cd5efcfec64509',
    licence: 'MIT',
    tv: { folders: ['Shared'], show: 'ContentView()' },
    lacks: 'maps',
  },
  localmedia: {
    name: 'LocalMediaTV',
    icon: ['play.tv.fill', 'ff6482', '8f1239'],
    about: 'Films from a computer at home, in Chinese',
    repo: 'widmonstertony/LocalMediaTV',
    commit: 'a18b7e1bd7cc02204f506b13d83d98c8c4455895',
    licence: 'MIT',
    tv: {
      folders: ['App'],
      show: 'AppPathLocal()',
      // What its app gives to its first screen.
      code: `struct AppPathLocal: View {
    @StateObject private var catalog = CatalogStore()
    @StateObject private var library = LibraryStore()
    @AppStorage("catalogAddress") private var address = ""
    var body: some View {
        RootView().environmentObject(catalog).environmentObject(library)
            .task(id: address) { await catalog.load(address: address) }
    }
}
`,
    },
    lacks: 'your computer with films. It shows its own examples',
  },
  hikes: {
    name: 'OpenHikes',
    about: 'Hikes and a recording, with its own sample data',
    repo: 'ZsomborRajki/OpenHikes',
    commit: '1f7881485f537b9f98e8b5b4f56925aa05c40913',
    licence: 'MIT',
    watch: {
      folders: ['OpenHikesWatch', 'OpenHikesShared/Sources'],
      show: 'AppPathHikes()',
      // The same as its app does for its own screenshots.
      code: `struct AppPathHikes: View {
    @State private var model = WatchModel()
    var body: some View {
        WatchRootView(screen: WatchLaunchEnvironment.configuration.screen)
            .environment(model)
            .onAppear { model.applySeededFixture() }
    }
}
`,
      arguments: ['--ui-testing', '--ui-test-recording=running'],
    },
    lacks: 'maps, GPS and the iPhone',
  },
  watchkit: {
    name: 'WatchKit UI Sample',
    about: 'Most controls of a watch',
    repo: 'NAOYA-MAEDA-DEV/WatchKit-UI-Sample',
    commit: '7958311737648588c291122edc2d730309754758',
    licence: 'MIT',
    watch: { folders: ['WatchKit-UI-Sample Watch App'], show: 'ContentView()' },
    lacks: 'maps, 3D, media, motion and haptics',
  },
  complications: {
    name: 'ComplicationKit',
    about: 'Complications on a watch face',
    repo: 'halilozel1903/ComplicationKit',
    commit: 'c25ee4b8caca13ffe5f5d7e1934dc7c5353818e8',
    licence: 'MIT',
    watch: {
      folders: ['Example/ComplicationDemo', 'Example/Shared', 'Sources/ComplicationKit'],
      show: 'ContentView(scene: nil)',
    },
    lacks: 'the real watch faces',
  },
};

const wrapper = 'AppPathSample.swift';
const keep = 'apppath-tv-samples';

/** One file of a commit. It never changes, so this browser keeps it. */
async function read(repo, commit, path) {
  const url = `https://raw.githubusercontent.com/${repo}/${commit}/${path.split('/').map(encodeURIComponent).join('/')}`;
  const kept = await globalThis.caches?.open(keep).catch(() => undefined);
  const known = await kept?.match(url);
  if (known) return known;
  const answer = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!answer.ok) throw Error(`GitHub answered ${answer.status} for ${path}`);
  await kept?.put(url, answer.clone()).catch(() => {});
  return answer;
}

/** The files of a sample for the engine, and the one to open. */
export async function readSample(id, on, told = () => {}) {
  const sample = samples[id];
  const { show, code = '', folders, arguments: words = [] } = sample[on];
  const wanted = [{ ...sample, folders }, ...(sample.packages ?? [])].flatMap(({ repo, commit, folders }) =>
    (lists[`${repo}@${commit}`] ?? [])
      .filter((path) => folders.some((folder) => path.startsWith(folder + '/')))
      .map((path) => ({ repo, commit, path })),
  );
  const files = { [wrapper]: `import SwiftUI\n${code}#Preview {\n    ${show}\n}\n` };
  let next = 0;
  let done = 0;
  const work = async () => {
    for (let one; (one = wanted[next++]); told(++done, wanted.length)) {
      const answer = await read(one.repo, one.commit, one.path);
      const isText = /\.(?:swift|json|strings|xcstrings)$/.test(one.path);
      files[one.path] = isText ? await answer.text() : new Uint8Array(await answer.arrayBuffer());
    }
  };
  await Promise.all(Array.from({ length: 12 }, work)).catch((error) => {
    throw Error(`${sample.name} could not be read from GitHub. ${error.message}`);
  });
  return { files, open: wrapper, arguments: words };
}
