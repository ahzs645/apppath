import { readMiniApp, MAX_MINI_APP_BYTES } from 'apppath-mini-reader';

// Run the pinned PGMaps validator, including CRCs and the entire search
// index, off the UI thread. Only known messages cross the error boundary.
// Arbitrary exception text may contain archive data or a local filename.
const messages = new Set([
  'Damaged mini map manifest.',
  'Damaged mini map. Download the ZIP again.',
  'Damaged mini map search index.',
  'The legend does not match the map layers.',
  'Use PMTiles v3 vector tiles with gzip or no compression.',
  'Incorrect files for this mini map version.',
]);
self.onmessage = async ({ data: file }) => {
  if (!(file instanceof Blob) || file.size <= 22 || file.size > MAX_MINI_APP_BYTES) {
    self.postMessage({ error: 'Choose a PGMaps ZIP up to 200 MiB.' });
    return;
  }
  let phase,
    step = -1,
    bytes = 0;
  function progress(label, chunk) {
    bytes += chunk.byteLength;
    const next = Math.floor((100 * bytes) / file.size);
    if (label !== phase || next > step) {
      self.postMessage({ progress: label + '… ' + Math.min(99, next) + '%' });
      phase = label;
      step = next;
    }
  }
  try {
    const result = await readMiniApp(
      {
        size: file.size,
        async read(start, length) {
          return new Uint8Array(await file.slice(start, start + length).arrayBuffer());
        },
      },
      (chunk) => progress('Checking map tiles', chunk),
      (chunk) => progress('Checking search index', chunk),
    );
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({
      error: messages.has(error?.message)
        ? error.message
        : 'Invalid mini map. Choose a PGMaps ZIP with a manifest and vector map.',
    });
  }
};
