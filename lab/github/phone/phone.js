// The instant preview's phone with the source of a public repository instead of
// TCGer's. The page around it hands the files over. In the viewer it reads them
// itself:
//   ?repo=owner/name@commit&path=folder&app=file&view=screen
import { readLink } from '../link.js';
import { picturesOf, readRepo, resolve } from '../read.js';
import { readProject, root, wholeApp, wrapper } from '../swift.js';

const query = new URLSearchParams(location.search);
const say = (text, wrong) => {
  const status = document.getElementById('status');
  status.textContent = text;
  if (wrong) status.dataset.error = 'true';
};

// The look and the parts of the instant preview's own page.
async function borrow() {
  const text = await (await fetch('./index.html')).text();
  const page = new DOMParser().parseFromString(text, 'text/html');
  document.head.append(page.querySelector('style'));
  document.body.prepend(page.getElementById('screen'));
}

async function start() {
  const frame = window.frameElement;
  if (!frame) {
    // Alone in a tab there is nothing to hand the files over, so the page does it.
    const url = new URL('../', import.meta.url);
    for (const key of ['repo', 'path', 'app']) if (query.has(key)) url.searchParams.set(key, query.get(key));
    if (query.has('view')) url.searchParams.set('screen', query.get('view'));
    return location.replace(url);
  }
  await borrow();
  let { source, project } = frame.appPathRepo || {};
  if (!source) {
    const link = readLink(query.get('repo'));
    if (query.has('path')) link.path = query.get('path');
    source = await readRepo(await resolve(link), {
      told: ({ done, all }) => say(`Reading the Swift source… ${done} of ${all}`),
    });
    project = readProject(source.files, query.get('app'));
  }
  if (!project.screens.length) throw Error('This version has no screen that opens by itself.');
  const wanted = query.get('view') || wholeApp;
  if (!project.screens.some(({ name }) => name === wanted)) {
    const url = new URL(location.href);
    url.searchParams.set('view', project.screens[0].name);
    if (query.has('view')) throw Error(`This version has no screen “${wanted}”.`);
    // The instant preview reads the name from the address.
    history.replaceState(null, '', url);
  }
  const skipped = new Set(project.without);
  const files = Object.fromEntries(
    Object.entries(source.files)
      .filter(([name]) => !skipped.has(name))
      .map(([name, text]) => [root + name, text]),
  );
  files[wrapper] = project.text;
  frame.appPathSource = {
    name: source.repo + ' ' + source.sha.slice(0, 7),
    ref: source.sha,
    url: `https://github.com/${source.repo}/tree/${source.sha}`,
    files,
    picture: picturesOf(source, root),
  };
  document.title = source.repo + ' · AppPath';
  await import('../../instant/phone.js');
}
try {
  await start();
} catch (error) {
  console.error(error);
  say(error.message, true);
}
