import assert from 'node:assert/strict';
import test from 'node:test';
import { canOfferRideEngine } from '../scripts/apps/pgmaps/ride-support.js';
import { catalogue } from '../scripts/apps/views/build.js';
import { galleryRide } from '../scripts/apps/views/ride.js';

const rows = catalogue();
const start = rows.find((row) => row.id === 'ski-last-spike');

function gallery(requestAdapter = async () => ({})) {
  const button = { hidden: true };
  const confirm = {};
  const dialog = {
    open: false,
    querySelector: (key) => (key === '#restart-ride' ? confirm : null),
    showModal() {
      this.open = true;
    },
    close() {
      this.open = false;
    },
  };
  const host = {
    navigator: { gpu: { requestAdapter } },
    isSecureContext: true,
    Worker: class {},
    OffscreenCanvas: class {},
    HTMLCanvasElement: class {
      transferControlToOffscreen() {}
    },
    crypto,
    WebAssembly,
    URL,
    AbortSignal,
  };
  const frames = [];
  const pause = test.mock.fn();
  const prepare = galleryRide({ button, dialog, pause, restart: (choice) => open(start, choice) }, host);
  function open(row, choice) {
    const frame = { isConnected: false, src: row.url };
    const ready = prepare(frame, row, choice);
    if (frames.length) frames.at(-1).isConnected = false;
    frames.push(frame);
    frame.isConnected = true;
    return ready;
  }
  return { open, button, dialog, confirm, frames, pause, host };
}

test('Only The Last Spike start checks for an adapter and offers a restart', async () => {
  const probe = test.mock.fn(async () => ({}));
  const { open, button, frames } = gallery(probe);
  for (const row of [...rows, { ...start, app: 'TCGer' }]) {
    await open(row);
    assert.equal(button.hidden, row !== start, row.id);
    assert.equal(frames.at(-1).appPathRidePreference, undefined);
  }
  assert.equal(probe.mock.callCount(), 1);
  assert.deepEqual(probe.mock.calls[0].arguments, [], 'The gallery does not request a discrete GPU');
});

test('Cancel keeps the current phone. Only a confirmed restart opts in, with the same public URL', async () => {
  const { open, button, dialog, confirm, frames, pause } = gallery();
  await open(start, 'smartimposter');
  const original = frames[0];
  button.onclick();
  assert(dialog.open);
  assert.equal(pause.mock.callCount(), 1);
  dialog.close();
  confirm.onclick();
  assert.deepEqual(frames, [original]);
  assert(original.isConnected);
  assert.equal(original.appPathRidePreference, undefined);

  button.onclick();
  confirm.onclick();
  assert(!dialog.open && button.hidden);
  assert.equal(frames[1].appPathRidePreference, 'smartimposter');
  assert.equal(frames[1].src, original.src);
  confirm.onclick();
  assert.equal(frames.length, 2);
  await open(start);
  assert.equal(frames[2].appPathRidePreference, undefined);
  assert(!button.hidden);
});

test('Navigating away discards both a late adapter and an open confirmation', async () => {
  const adapter = Promise.withResolvers();
  const { open, button, dialog, confirm, frames } = gallery(() => adapter.promise);
  const pending = open(start);
  await open(rows[0]);
  adapter.resolve({});
  await pending;
  assert(button.hidden);
  await open(start);
  button.onclick();
  await open(rows[0]);
  assert(button.hidden && !dialog.open);
  confirm.onclick();
  assert.equal(frames.length, 4);
});

test('No opt-in on blocked, offline or unsupported browsers', async () => {
  for (const probe of [() => null, () => Promise.reject(Error('Denied'))]) {
    const { open, button } = gallery(probe);
    await open(start);
    assert(button.hidden);
  }
  const probe = test.mock.fn();
  const { open, button, host } = gallery(probe);
  host.navigator.onLine = false;
  await open(start);
  assert(button.hidden);
  host.navigator.onLine = true;
  host.isSecureContext = false;
  await open(start);
  assert(button.hidden);
  assert.equal(probe.mock.callCount(), 0);
});

test('A blocked WebGPU getter or non-callable adapter leaves the phone and gallery usable', async () => {
  const { open, button, host } = gallery(true);
  assert.equal(canOfferRideEngine(host), false);
  Object.defineProperty(host.navigator, 'gpu', {
    get() {
      throw new Error('Denied by browser policy');
    },
  });
  assert.equal(canOfferRideEngine(host), false);
  await open(start);
  assert(button.hidden);
});
