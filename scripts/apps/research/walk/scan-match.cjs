// SwiftAnywhere can emit both candidates' text even when its horizontal
// viewport is only six points tall. Inspect the actual CSS-pixel capture.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function checkMatchCards(png, build, labels) {
  const { width, height, channels, data } = require('fast-png').decode(png);
  assert.deepEqual([width, height], build === 'release' ? [440, 956] : [402, 874]);
  const order = ['#1', 'Charizard ex', 'PAF', '99%', '#2', 'Pikachu', build === 'release' ? 'PR' : 'CEL', '35%'];
  const first = labels.indexOf('#1');
  assert.deepEqual(labels.slice(first, first + order.length), order, 'Unexpected match order or details');
  // Both builds use a 16-point inset, 116 × 162 previews and a 12-point gap.
  // Find the blue outline instead of assuming the description wraps identically.
  function pixels(x, y, w, h, test) {
    let count = 0;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
      const pos = (j * width + i) * channels;
      if (test(data[pos], data[pos + 1], data[pos + 2])) count++;
    }
    return count;
  }
  let top = 360;
  while (top < 460 && pixels(16, top, 116, 1, (r, g, b) => b > 210 && b - r > 50) < 70) top++;
  assert(top < 460, 'Missing selected scan candidate');
  const ink = (r, g, b) => Math.min(r, g, b) < 230;
  const cards = [16, 144].map((x, i) => {
    const name = order[i * 4 + 1];
    const body = pixels(x + 8, top + 10, 100, 142, (r, g, b) => Math.min(r, g, b) < 253);
    assert(body > 12500, 'Clipped card preview for ' + name);
    assert(pixels(x + 6, top + 6, 34, 22, ink) > 80, 'Missing rank for ' + name);
    // The one-line sample names, set codes and scores must all survive
    // clipping. A visible leading edge or a pair of empty cards cannot pass.
    const rows = [];
    for (let y = top + 166; y < top + 260; y++) {
      if (pixels(x, y, 116, 1, ink) < 2) continue;
      if (!rows.length || y - rows.at(-1)[1] > 2) rows.push([y, y]);
      else rows.at(-1)[1] = y;
    }
    assert(rows.length === 3 && rows.every(([a, b]) => b - a >= 4), 'Clipped match details for ' + name);
    return { name, rows };
  });
  return { sha256: digest(png), top, cards };
}

function currentMatchCapture(item, folder) {
  if (!/^(release|project)-example-isolated-scan-match$/.test(item.id)) return true;
  const file = join(folder, item.id + '.png');
  return item.matchCards?.cards?.length === 2 && existsSync(file) &&
    digest(readFileSync(file)) === item.matchCards.sha256;
}

module.exports = { checkMatchCards, currentMatchCapture };
