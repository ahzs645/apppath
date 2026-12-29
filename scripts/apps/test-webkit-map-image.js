// A local WebKit check for the same file service and decoder as the host.
// No Field bundle, GL map, server or network access is needed.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { webkit } from 'playwright-core';

const { outputFiles } = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('.', import.meta.url)),
    contents:
      "export {services} from './services'; export {cachedMapPNG} from './memory-files'; export {mapImages} from './pgmaps/image-source';",
  },
  bundle: true,
  write: false,
  globalName: 'bridge',
  define: { SKI_ASSETS: '{}' },
});
const browser = await webkit.launch({ executablePath: process.env.WEBKIT_PATH });
try {
  const page = await browser.newPage({ offline: true });
  await page.route('https://test.invalid/', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="2" height="1"></canvas>' }),
  );
  await page.goto('https://test.invalid/');
  await page.addScriptTag({
    path: fileURLToPath(new URL('./node_modules/maplibre-gl/dist/maplibre-gl.js', import.meta.url)),
  });
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const { cachedMapPNG, services, mapImages } = bridge;
    const { File, Paths } = services['expo-file-system'];
    const canvas = document.querySelector('canvas');
    const context = canvas.getContext('2d');
    context.fillStyle = '#e5177e';
    context.fillRect(0, 0, 1, 1);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const pending = new Set();
    let created = 0;
    const create = URL.createObjectURL,
      revoke = URL.revokeObjectURL;
    URL.createObjectURL = (file) => {
      const url = create(file);
      pending.add(url);
      created++;
      return url;
    };
    URL.revokeObjectURL = (url) => {
      pending.delete(url);
      revoke(url);
    };
    // Drive the real GL JS ImageSource loader. The stub only hosts the
    // source and supplies a pass-through request transform.
    const images = mapImages(cachedMapPNG);
    maplibregl.addProtocol(images.protocol, images.load);
    let source, done;
    const map = {
      _requestManager: { transformRequest: (url) => ({ url }) },
      getSource: () => source,
      addSource(id, options) {
        source = new maplibregl.ImageSource(id, options);
        source.on('data', (event) => {
          if (event.sourceDataType === 'metadata') done();
        });
        source.on('error', (event) => done(event.error));
        source.onAdd(map);
      },
    };
    const item = images.attach(map, 'overlay');
    async function decode(payload, offset = 0) {
      const file = new File(Paths.cache, 'ski-' + crypto.randomUUID() + '.png');
      file.write(payload);
      const previous = source?.image;
      const position = source?.coordinates;
      const ready = new Promise((resolve) => {
        done = resolve;
      });
      const corners = [
        [-1 + offset, 1],
        [1, 1],
        [1, -1],
        [-1 + offset, -1],
      ];
      if (!item.update(file.uri, corners)) throw Error('Missing file');
      file.delete();
      const retained = () => source.image === previous && source.coordinates === position;
      if (previous && !retained()) throw Error('Dropped raster while decoding replacement');
      const error = await ready;
      if (error) {
        if (!retained()) throw Error('Dropped raster after a decode error');
        throw error;
      }
      if (source.image === previous || source.coordinates !== corners)
        throw Error('Image and corners did not update together');
      previous?.close?.();
      // Draw after the decoder has already released its temporary URL.
      const data = source.image;
      context.clearRect(0, 0, 2, 1);
      context.drawImage(data, 0, 0);
      return { type: data.constructor.name, pixels: Array.from(context.getImageData(0, 0, 2, 1).data) };
    }
    const bitmap = typeof createImageBitmap === 'function' ? await decode(bytes) : null;
    Object.defineProperty(window, 'createImageBitmap', { value: undefined, configurable: true });
    const fallback = await decode(bytes, 0.1);
    const active = pending.size;
    const corrupt = await decode(bytes.slice(0, 8)).then(
      () => false,
      (error) => error.name === 'EncodingError',
    );
    item.remove(false);
    source.onRemove();
    maplibregl.removeProtocol(images.protocol);
    return { bitmap, fallback, active, corrupt, created, remaining: pending.size };
  });
  const pixels = [229, 23, 126, 255, 0, 0, 0, 0];
  if (result.bitmap) assert.deepEqual(result.bitmap, { type: 'ImageBitmap', pixels });
  assert.deepEqual(result.fallback, { type: 'HTMLImageElement', pixels });
  assert(result.corrupt, 'The incomplete PNG must fail decoding');
  assert.equal(result.created, 2);
  assert.equal(result.active, 0);
  assert.equal(result.remaining, 0);
  console.log('WebKit map image decode', result);
} finally {
  await browser.close();
}
