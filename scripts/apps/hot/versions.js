// In the viewer while the hot reload server is on: the versions of screens and
// the workflows that a coding agent wrote to the .versions and .flows folders.
import { addVersions } from '/lab/board/versions.js';
import { addFlows } from '/lab/board/flows.js';

document.documentElement.dataset.versions = '.versions';
const seen = new Map();
async function read(first) {
  const files = await (await fetch('/lab/hot/versions')).json();
  const added = [],
    flows = [],
    problems = [];
  for (const { folder, file, text } of files) {
    if (seen.get(folder + file) === text) continue;
    seen.set(folder + file, text);
    const isFlow = folder === '.flows';
    const result = isFlow ? addFlows(text, file) : addVersions(text, undefined, file);
    (isFlow ? flows : added).push(...result.added);
    problems.push(...result.problems.map((problem) => file + ': ' + problem));
  }
  if (!added.length && !flows.length && !problems.length) return;
  dispatchEvent(new CustomEvent('apppath-versions', { detail: first ? {} : { added, flows, problems } }));
}
await read(true);
new EventSource('/lab/hot/events?app=versions').onmessage = ({ data }) => {
  if (JSON.parse(data).type === 'versions') read();
};
