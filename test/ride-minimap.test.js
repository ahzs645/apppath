import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { build } from 'esbuild';
import { installRide } from '../scripts/apps/pgmaps/ride-loader.js';

const repo = resolve(process.env.MOBILE_SOURCES || '.sources/mobile', 'pgmaps');
const hill = 'vendor/hart-ski-hill';
const view = join(repo, hill, 'src/game/rideView.ts');
const setup = { skip: !existsSync(view) && 'Run scripts/apps/setup.sh for PGMaps and Hart' };

// Run Hart's own draw path in the ride that AppPath builds. Record the canvas
// operations without starting WebGL. Hart keeps one window of the hill's map in
// memory, so a phone never holds the picture of a whole mountain.
async function ride() {
  const { outputFiles } = await build({
    entryPoints: [view],
    format: 'cjs',
    bundle: true,
    write: false,
    plugins: [
      {
        name: 'ride',
        setup(b) {
          installRide(b, repo);
          b.onResolve({ filter: /^\.{1,2}\// }, ({ path, importer }) => {
            if (importer === view && !['../map/mapRenderer', './minimapWindow'].includes(path))
              return { path, external: true };
          });
        },
      },
    ],
  });
  const module = { exports: {} },
    window = { devicePixelRatio: 1 };
  let paints = 0,
    image,
    commands;
  const document = { createElement: () => ({ getContext: () => ({ scale() {} }) }) };
  runInNewContext(outputFiles[0].text, { window, document, module, require: () => ({}) });
  const minimapCtx = new Proxy(
    {},
    {
      get:
        (_, name) =>
        (...args) => {
          if (name === 'drawImage') return (image = args);
          if (name === 'createRadialGradient') return { addColorStop() {} };
          commands.push([name, ...args]);
        },
    },
  );
  const terrain = { localWidth: 5724, localHeight: 4868 };
  let source;
  const rider = Object.assign(Object.create(module.exports.RideView.prototype), {
    hill: { terrain, lifts: [{ local: [{ x: 123, z: 456 }] }] },
    minimapCtx,
    minimapCanvas: {},
    runClock: { underWay: () => null },
    updateRouteLine() {},
    mapRenderer: {
      render(ctx, width, height, transform, layers, { route }) {
        paints++;
        source = { width, height, transform, layers: { ...layers }, route };
      },
    },
  });
  return {
    route: (line) => rider.setRoute(line),
    terrain,
    draw(x, z, heading, dpr) {
      commands = [];
      image = null;
      window.devicePixelRatio = dpr;
      rider.ride = { pos: { x, z }, heading };
      rider.drawMinimap();
      const [canvas, left, top, width, height] = image;
      const { offsetX, offsetY, scale } = source.transform;
      const scaleDpr = Math.min(dpr, 2);
      assert.equal(canvas.width, Math.ceil(source.width * scaleDpr));
      assert.equal(canvas.height, Math.ceil(source.height * scaleDpr));
      assert.equal(width, canvas.width / scaleDpr);
      assert.equal(height, canvas.height / scaleDpr);
      return {
        paints,
        commands,
        canvas,
        layers: source.layers,
        route: source.route,
        left,
        top,
        width,
        height,
        px: rider.minimapCanvas.width,
        scale,
        origin: [offsetX + left, offsetY + top],
      };
    },
  };
}

test(
  'a moving, rotating ride preserves trails, labels, route and pointer at each screen scale',
  setup,
  async () => {
    const current = await ride();
    const route = {
      geometry: [
        { x: 4648, z: 3115 },
        { x: 4670, z: 3140 },
      ],
    };
    for (const dpr of [1, 1.5, 2, 3]) {
      current.route(route);
      let first;
      for (const position of [
        [4648, 3115, 0.47579],
        [4652, 3119, -1.2],
        [3220, 2250, Math.PI],
        [0, 0, 0],
        [5724, 0, 1],
        [5724, 4868, 2],
        [0, 4868, 3],
      ]) {
        const b = current.draw(...position, dpr);
        assert.equal(b.px, 176 * Math.min(dpr, 2));
        assert.equal(b.scale, 176 / 250);
        assert.ok(b.commands.some(([op, label]) => op === 'fillText' && label === 'N'));
        assert.ok(b.layers.showRuns && b.layers.showLifts && b.layers.showForest);
        assert.equal(b.route, route);
        // The map drawn whole would put the rider at this place.
        const [x, z] = position;
        for (const [i, at] of [x, z].entries())
          assert.ok(Math.abs(b.origin[i] + at * b.scale) < 1e-8, `Moved from ${at}`);
        // The whole visible circle must fit, even after rotating at hill edges.
        const reach = 176 * Math.hypot(0.5, 0.62);
        assert.ok(
          -b.left >= reach && -b.top >= reach && b.left + b.width >= reach && b.top + b.height >= reach,
        );
        assert.equal(b.canvas.width * b.canvas.height * 4, 4 * 1024 * 1024);
        if (!first) first = b;
        if (position[0] === 4652) assert.equal(b.canvas, first.canvas);
        if (position[0] === 3220) assert.notEqual(b.canvas, first.canvas);
      }
    }
  },
);

test('changing route or pixel ratio refreshes the map, small hills keep one image', setup, async () => {
  const m = await ride();
  m.terrain.localWidth = 700;
  m.terrain.localHeight = 540;
  const first = m.draw(10, 20, 0, 1);
  const end = m.draw(680, 510, 3, 1);
  assert.equal(end.canvas, first.canvas);
  const large = m.draw(680, 510, 3, 2);
  assert.notEqual(large.canvas, end.canvas);
  assert.equal(m.draw(60, 10, 1, 3).canvas, large.canvas);
  m.route(null);
  const reset = m.draw(60, 10, 1, 3);
  assert.notEqual(reset.canvas, large.canvas);
  assert.equal(reset.paints, 3);
  assert.equal(reset.route, null);
});
