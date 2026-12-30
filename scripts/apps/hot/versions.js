// In the viewer while the hot reload server is on: the versions of screens that
// a coding agent wrote to the .versions folder.
import { addVersions } from '/lab/board/versions.js';

document.documentElement.dataset.versions = '.versions';
const seen = new Map();
async function read(first) {
  const files = await (await fetch('/lab/hot/versions')).json();
  const added = [],
    problems = [];
  for (const { file, text } of files) {
    if (seen.get(file) === text) continue;
    seen.set(file, text);
    const result = addVersions(text, undefined, file);
    added.push(...result.added);
    problems.push(...result.problems.map((problem) => file + ': ' + problem));
  }
  if (!added.length && !problems.length) return;
  dispatchEvent(new CustomEvent('apppath-versions', { detail: first ? {} : { added, problems } }));
}
await read(true);
new EventSource('/lab/hot/events?app=versions').onmessage = ({ data }) => {
  if (JSON.parse(data).type === 'versions') read();
};
