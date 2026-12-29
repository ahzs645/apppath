import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import test from 'node:test';
import { localMapExport } from '../scripts/apps/pgmaps/lab-export.js';
import { browserLabExport } from '../scripts/apps/pgmaps/lab-export-loader.js';

const uri =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const png = Buffer.from(uri.split(',')[1], 'base64');
const source = '© OpenStreetMap contributors · Project boundaries';

function browser(t) {
  const controller = new AbortController();
  const marks = [
    { kind: 'fill', x: 0, y: 0, width: 390, height: 778, color: '#0f172a' },
    {
      kind: 'text',
      x: 16,
      y: 29,
      width: 358,
      value: 'Index Lab',
      color: '#fff',
      size: 22,
      bold: true,
      align: 'left',
    },
    { kind: 'map', x: 0, y: 56, width: 390, height: 700 },
    { kind: 'text', x: 16, y: 771, width: 358, value: source, color: '#ddd', size: 11, align: 'left' },
    { kind: 'gradient', x: 168, y: 702, width: 200, height: 9, colors: ['red', 'white', 'blue'] },
    { kind: 'text', x: 368, y: 724, width: 100, value: '100', color: '#333', size: 11, align: 'right' },
  ];
  const request = { image: { uri, marks, width: 390, height: 778 }, filename: 'index-lab-2026-01-map.png' };
  const calls = [];
  const context = {
    scale: (...args) => calls.push(['scale', ...args]),
    fillRect(...args) {
      calls.push(['rect', this.fillStyle, ...args]);
    },
    drawImage(image, ...args) {
      calls.push(['map', image.src, ...args]);
    },
    fillText(...args) {
      calls.push(['text', this.font, this.textAlign, ...args]);
    },
    createLinearGradient(...args) {
      calls.push(['gradient', ...args]);
      return { addColorStop: (...stop) => calls.push(['stop', ...stop]) };
    },
  };
  const canvas = {
    getContext: (kind) => kind === '2d' && context,
    toBlob(done, type) {
      calls.push(['encode', this.width, this.height, type]);
      done(new Blob([png], { type }));
    },
  };
  const frame = { frameElement: null };
  const globals = {
    window: frame,
    document: {
      createElement(name) {
        if (name === 'canvas') return canvas;
        assert.equal(name, 'a');
        return { download: '', click: () => assert.fail('automatic download') };
      },
    },
    Image: class {
      naturalWidth = 780;
      async decode() {
        assert.equal(this.src, uri);
      }
      removeAttribute(key) {
        delete this[key];
      }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => (previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]));
  }
  t.after(() => controller.abort());
  return {
    controller,
    frame,
    request,
    canvas,
    calls,
    prepare: () => localMapExport(request, controller.signal),
  };
}

test('Lab PNG follows the supplied artwork, scale, legend and source credits, then releases its URL', async (t) => {
  const { calls, canvas, controller, prepare } = browser(t);
  const result = await prepare();
  assert.equal(result.credit, source);
  assert.equal(result.preview, result.href);
  assert.equal(result.filename, 'index-lab-2026-01-map.png');
  assert.equal(resolveObjectURL(result.href).type, 'image/png');
  assert.deepEqual(calls.slice(0, 6), [
    ['scale', 2, 2],
    ['rect', '#0f172a', 0, 0, 390, 778],
    ['text', '600 22px system-ui, sans-serif', 'left', 'Index Lab', 16, 29, 358],
    ['map', uri, 0, 56, 390, 700],
    ['text', '400 11px system-ui, sans-serif', 'left', source, 16, 771, 358],
    ['gradient', 168, 0, 368, 0],
  ]);
  assert.deepEqual(calls.slice(6, 9), [
    ['stop', 0, 'red'],
    ['stop', 0.5, 'white'],
    ['stop', 1, 'blue'],
  ]);
  assert.deepEqual(calls.at(-1), ['encode', 780, 1556, 'image/png']);
  assert.equal(canvas.width, 0);
  controller.abort();
  assert.equal(resolveObjectURL(result.href), undefined);
});

test('Lab report receives the composed PNG bytes and its local PDF link is separate from the preview', async (t) => {
  const { controller, request, prepare } = browser(t);
  request.renderPdf = async (input) => {
    assert.deepEqual(Buffer.from(input), png);
    return new TextEncoder().encode('%PDF-1.7');
  };
  const result = await prepare();
  assert.equal(result.filename, 'index-lab-2026-01-report.pdf');
  assert.equal(resolveObjectURL(result.preview).type, 'image/png');
  assert.equal(resolveObjectURL(result.href).type, 'application/pdf');
  controller.abort();
  assert.equal(resolveObjectURL(result.preview), undefined);
  assert.equal(resolveObjectURL(result.href), undefined);
});

test('sandboxed readers can preview a map without enabling local downloads', async (t) => {
  const { frame, request, prepare } = browser(t);
  frame.frameElement = { hasAttribute: () => true, sandbox: { contains: () => false } };
  request.renderPdf = () => assert.fail('should not start a report');
  const result = await prepare();
  assert.equal(resolveObjectURL(result.preview).type, 'image/png');
  assert.equal(result.href, undefined);
});

test('refuses missing attribution, remote image URLs, excessive dimensions and failed encoders', async (t) => {
  const { canvas, calls, request, prepare } = browser(t);
  const { image } = request;
  image.uri = 'https://example.org/map.png';
  await assert.rejects(prepare, /PNG/);
  image.uri = uri;
  image.height = 100000;
  await assert.rejects(prepare, /large/);
  assert.equal(calls.length, 0);
  image.height = 778;
  request.renderPdf = () => png;
  await assert.rejects(prepare, /PDF/);
  canvas.toBlob = (done) => done(null);
  await assert.rejects(prepare, /PNG/);
  image.marks.splice(3, 1);
  await assert.rejects(prepare, /credits/);
});

test('closing before encoding finishes abandons the export and clears the canvas', async (t) => {
  const { controller, canvas, request, prepare } = browser(t);
  request.renderPdf = () => assert.fail('closed report');
  canvas.toBlob = (done) => {
    controller.abort();
    done(new Blob([png], { type: 'image/png' }));
  };
  await assert.rejects(prepare, { name: 'AbortError' });
  assert.equal(canvas.width, 0);
});

test('the adapter rejects an unfamiliar PGMaps image writer', () => {
  assert.throws(() => browserLabExport('const snapshot = await host.captureMap()'), /Review PGMaps/);
});
