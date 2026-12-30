import { MAX_MINI_APP_BYTES } from '@/lib/mapApps/miniApp';
import { maxIndexBytes } from '@/lib/mapApps/miniMapIndex';
import { openTiles } from '@/pages/mini-apps/tiles';
import { validateMiniFile } from './mini-worker.js';

let sequence = 0;

// Keep the picker synchronous with the user's press. Do not retain a File
// (including its name) in a hidden form or React state after the selection.
export function pickMiniZip(signal) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const unavailable = 'Tap Open ZIP to choose a file on this device.';
    if (document.hidden || window.navigator?.userActivation?.isActive === false) throw Error(unavailable);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip,application/x-zip-compressed';
    input.multiple = false;
    input.hidden = true;
    function finish(file, error) {
      signal.removeEventListener('abort', abort);
      input.oncancel = input.onchange = null;
      input.value = '';
      input.remove();
      if (error) reject(error);
      else resolve(file);
    }
    function abort() {
      finish(undefined, signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
    input.oncancel = () => finish();
    input.onchange = () => finish(input.files?.length === 1 ? input.files[0] : undefined);
    try {
      document.body.append(input);
      input.click();
    } catch {
      finish(undefined, Error(unavailable));
    }
  });
}

function section(file, { offset, length }, limit) {
  if (
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(length) ||
    offset < 0 ||
    length <= 0 ||
    length > limit ||
    offset + length > file.size
  )
    throw Error('Incomplete mini map.');
  return file.slice(offset, offset + length);
}

// Field normally installs the archive into a library. Hand the same viewer
// the two validated Blob ranges instead. No path, global file cache or object
// URL for the data. Search parses its index only when the user opens it.
export async function openLocalMiniMap(signal, progress) {
  const file = await pickMiniZip(signal);
  signal.throwIfAborted();
  if (!file) return;
  if (file.size <= 22 || file.size > MAX_MINI_APP_BYTES) throw Error('Choose a PGMaps ZIP up to 200 MiB.');
  const checked = await validateMiniFile(file, signal, progress);
  signal.throwIfAborted();
  const { manifest, hiking } = checked;
  const index = checked.index && section(file, checked.index, maxIndexBytes);
  if (!!index !== (manifest.format === 'pgmaps-minimap-v2')) throw Error('Invalid mini map search index.');
  progress('Opening map tiles…');
  const tiles = await openTiles(section(file, checked, MAX_MINI_APP_BYTES)).catch(() => {
    throw Error('Cannot read the map tiles. Check the ZIP and try again.');
  });
  signal.throwIfAborted();
  const key = 'local-mini-' + ++sequence;
  return {
    key,
    uri: key,
    manifest,
    bytes: file.size,
    streetsHidden: true,
    localArchive: { tiles, index, hiking },
  };
}
