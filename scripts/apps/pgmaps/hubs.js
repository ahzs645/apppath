// PGMaps Field expects a local snapshot. Give that file to the existing
// adapter in memory, scoped to this reader instance. Never add it to a URL,
// storage, the download cache, a server request or the Pages build.
import { normalizeHubs } from '@/maps/project-explorer/adapters/ieaHubs';

const selected = new WeakMap();
export const localHubs = workspace => selected.get(workspace);
export const hubPrompt = 'Choose a local hubs.json or hubs.json.gz file to show the map pins. The file stays in this tab.';
const maxBytes = 2 * 1024 * 1024;

async function readSnapshot(file) {
  if (!file.size || file.size > maxBytes) throw Error('size');
  const prefix = new Uint8Array(await file.slice(0,2).arrayBuffer());
  let data = file.stream();
  if (prefix[0] === 31 && prefix[1] === 139) data = data.pipeThrough(new DecompressionStream('gzip'));
  const reader = data.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw Error('size');
    }
    chunks.push(value);
  }
  const { hubs } = JSON.parse(await new Blob(chunks).text());
  if (!Array.isArray(hubs) || !hubs.length || hubs.length > 10000) throw Error('rows');
  return { hubs: hubs.map(({ hub_name, market, type, longitude, latitude, value }) =>
    ({ hub_name, market, type, longitude, latitude, value })) };
}

export function chooseHubs(workspace, setMessage, retry) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.gz,application/json,application/gzip';
  input.hidden = true;
  input.addEventListener('cancel', () => input.remove(), { once:true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    try {
      const data = await readSnapshot(file);
      normalizeHubs(data, workspace.data.categories.map(c=>c.id));
      selected.set(workspace,data);
      setMessage('');
      retry(n=>n+1);
    } catch {
      setMessage('Choose a valid PGMaps hub snapshot with up to 10,000 records and 2 MB uncompressed.');
    }
  }, { once:true });
  document.body.append(input);
  input.click();
}
