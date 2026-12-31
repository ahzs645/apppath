// In the viewer while the hot reload server is on: the versions of screens and
// the workflows that a coding agent wrote to the .versions and .flows folders.
import { addVersions } from '/lab/board/versions.js';
import { addWork } from '/lab/board/links.js';

// Where an agent on this computer writes them.
const { folder } = globalThis.appPathWorkspace || {};
Object.assign(document.documentElement.dataset, {
  versions: folder ? folder + '/versions' : '.versions',
  flows: folder ? folder + '/flows' : '.flows',
});
const seen = new Map();
// The file can be read while it is being written.
function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
async function read(first) {
  const files = await (await fetch('/lab/hot/versions')).json();
  const added = [],
    flows = [],
    links = [],
    problems = [];
  for (const { folder, file, text } of files) {
    if (seen.get(folder + file) === text) continue;
    seen.set(folder + file, text);
    if (folder === '.agent') {
      const news = parse(text);
      // An earlier one is only for the list.
      const old = !news || Date.now() - news.time > 120000;
      if (news && Date.now() - news.time < 86400000)
        dispatchEvent(new CustomEvent('apppath-agent', { detail: { ...news, old } }));
      continue;
    }
    const isFlow = folder === '.flows';
    const result = isFlow ? addWork(text, file) : addVersions(text, undefined, file);
    (isFlow ? flows : added).push(...result.added);
    links.push(...(result.links || []));
    problems.push(...result.problems.map((problem) => file + ': ' + problem));
  }
  if (!added.length && !flows.length && !links.length && !problems.length) return;
  dispatchEvent(
    new CustomEvent('apppath-versions', { detail: first ? {} : { added, flows, links, problems } }),
  );
}
// An agent's own viewer must not follow what the agent itself saves.
if (!globalThis.appPathAgent) {
  await read(true);
  new EventSource('/lab/hot/events?app=versions').onmessage = ({ data }) => {
    const { type } = JSON.parse(data);
    if (type === 'versions') read();
    // A save, a commit or another branch.
    if (type === 'code') dispatchEvent(new Event('apppath-code-changed'));
  };
}
