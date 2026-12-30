// Shared by fresh browser launches and the offline review of completed
// results. These checks never run inside the distributed app.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import money from './tcger-prices.cjs';
import { sampleCameraSession } from './tcger-inventory.js';

const requireApp = createRequire(import.meta.url);
const swiftSize = (build) => build === 'release' ? [440, 956] : [402, 874];

// Optional PNG verification stays separate from the Swift display-list
// assertions. Earlier captures have no digest, so distinguish those in the
// offline report. Validate dimensions before decoding pixel data.
export function swiftPNG(item, bytes) {
  const [width, height] = swiftSize(item.build);
  assert(Buffer.isBuffer(bytes) && bytes.length >= 45 &&
    bytes.subarray(0, 16).toString('hex') === '89504e470d0a1a0a0000000d49484452' &&
    bytes.subarray(-12).toString('hex') === '0000000049454e44ae426082', 'Missing or incomplete Swift PNG');
  assert(bytes.readUInt32BE(16) === width && bytes.readUInt32BE(20) === height, 'Unexpected Swift PNG dimensions');
  const picture = { width, height, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  if (item.picture) assert.deepEqual(item.picture, picture, 'Swift PNG changed after capture');
  const { data, channels } = requireApp('fast-png').decode(bytes, { checkCrc: true });
  assert(channels >= 3, 'Expected a colour screenshot');
  // Exclude the status bar. A title and an otherwise empty loading surface
  // should not supply the only painted pixels.
  const body = data.subarray(width * 90 * channels);
  assert(body.some((value, i) => value !== body[i % channels]), 'Blank Swift PNG');
  return picture;
}

// Older scanner and shared session captures predate the camera flag.
// Apply the same requirement as a new walk without modifying the traces.
export function swiftCaptures(checks) {
  const captures = new Map();
  for (const [build, { sessions }] of Object.entries(checks)) {
    for (const [name, session] of Object.entries(sessions)) {
      const camera = sampleCameraSession(build, name);
      for (const row of session.captures || []) {
        captures.set(row.id, camera && !row.camera ? { ...row, camera: true } : row);
      }
    }
  }
  return captures;
}

// Playwright serializes this function. Use the actual SwiftAnywhere sample
// camera operation, never a symbol, a label or a camera permission request.
export function swiftCameraSize() {
  const host = window.__scHost;
  if (!host?.device) return;
  const ops = host.renderer?._backdropList?.ops || host.list?.ops || [];
  const { width, height } = host.device;
  const image = ops.find(
    (op) =>
      op.op === 'image' &&
      op.src?.startsWith('surface:sc-camera-') &&
      Number.isFinite(op.w) &&
      Number.isFinite(op.h) &&
      op.w >= width &&
      op.h >= height - 1,
  );
  return image && [Math.round(image.w), Math.round(image.h)];
}

function rectangle(rect, width, height) {
  if (!Array.isArray(rect) || rect.length !== 4 || !rect.every(Number.isFinite)) return false;
  const [left, top, right, bottom] = rect;
  return 0 <= left && left < right && right <= width && 0 <= top && top < bottom && bottom <= height;
}

export function checkSwiftEvidence(item, desired) {
  const { id, build, sheet, camera } = item;
  assert(desired && desired.id === id, 'Missing matching Swift capture');
  assert(['release', 'project'].includes(build) && id.startsWith(build + '-'), 'Wrong Swift build');
  const [width, height] = swiftSize(build);
  assert(Number.isInteger(item.labels) && item.labels > 0, 'Missing rendered labels');
  assert.deepEqual(item.icons, [], 'Unresolved symbols in ' + id);
  assert.deepEqual(item.missing, []);
  assert.deepEqual(item.unexpected, []);
  assert(Number.isInteger(item.keyboard) && item.keyboard >= 0, 'Invalid keyboard height');
  assert.equal(!!item.keyboard, !!desired.keyboard);

  const reference = desired.sheet;
  if (reference) assert(sheet, 'Expected the foreground sheet');
  if (sheet) {
    assert(sheet.visible === true && sheet.settled === true, 'Offscreen or transitioning sheet');
    assert(Number.isInteger(sheet.index) && sheet.index >= 0, 'Invalid sheet index');
    assert(rectangle(sheet.rect, width, height), 'Invalid sheet bounds');
    assert(
      Array.isArray(sheet.text) &&
        sheet.text.length > 0 &&
        sheet.labels === sheet.text.length &&
        sheet.text.every((t) => typeof t === 'string'),
      'Invalid foreground text',
    );
    if (reference) {
      assert(rectangle(reference.rect, width, height), 'Invalid reference sheet bounds');
      assert(sheet.rect.every((v, i) => Math.abs(v - reference.rect[i]) <= 1.5), 'Sheet moved');
    }
    // The full display list can also contain rows hidden below a modal.
    // The archived sheet references without separate foreground markers
    // were checked against the whole expected list. A lone Cancel or Done
    // on a different sheet cannot identify those destinations.
    const aliases = money.prices(id, [...desired.expected, ...desired.absent]);
    const matches = (t) => money.shown(sheet.text, t, aliases);
    if (reference) {
      const markers = reference.markers ?? desired.expected;
      assert(Array.isArray(markers) && markers.length > 0, 'Missing sheet markers');
      assert.deepEqual([...new Set(markers)].filter((t) => !matches(t)), [], 'Wrong foreground');
    } else {
      assert(desired.expected.some(matches), 'No expected label on the foreground sheet');
    }
  }
  if (desired.camera) {
    assert(camera, 'Missing sample camera measurement. Recheck the launch with the updated runner.');
    assert(
      Array.isArray(camera) &&
        camera.length === 2 &&
        camera.every(Number.isInteger) &&
        camera[0] >= width &&
        camera[1] >= height - 1,
      'Invalid sample camera size',
    );
  }
}
