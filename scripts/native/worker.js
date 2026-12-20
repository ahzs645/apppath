// Run with Bun. Capture the OpenPeach Fabric tree before the CLI's streaming
// serializer discards event callbacks and SVG vector draw lists.
import { createInterface } from 'node:readline';
import React from '../../.runtimes/openpeach/node_modules/react/index.js';
import { bundleResolvedReactNativeProject } from '../../.runtimes/openpeach/packages/react-native/src/project-resolver.ts';
import { resolveDevicePreset } from '../../.runtimes/openpeach/packages/core/src/device-presets.ts';
import { applyDeviceToExpoBridges } from '../../.runtimes/openpeach/packages/react-native/src/runtime/expo-extended.ts';
import {
  Platform,
  AccessibilityInfo,
  setWindowDimensions,
} from '../../.runtimes/openpeach/packages/react-native/src/index.ts';
import { createFabricRoot } from '../../.runtimes/openpeach/packages/react-native/src/fabric-renderer.ts';
import { computeLayout } from '../../.runtimes/openpeach/packages/core/src/scene.ts';
import { applyReactNativeFlexLayout } from '../../.runtimes/openpeach/packages/react-native/src/rn-runner.ts';
import { renderSceneWithSkia } from '../../.runtimes/openpeach/packages/core/src/skia-renderer.ts';
const [projectDir, platform] = process.argv.slice(2);
const device = resolveDevicePreset(platform === 'ios' ? 'iphone-17-pro' : 'pixel-9');
const { width, height, scale, safeArea } = device;
const viewport = { x: 0, y: 0, width, height };
applyDeviceToExpoBridges(device);
Platform.OS = platform;
Platform.Version = device.osVersion;
Platform.select = (options) => options[platform] ?? options.native ?? options.default;
setWindowDimensions({ width, height, scale, fontScale: 1 });
AccessibilityInfo.isReduceMotionEnabled = async () => true;
const bundle = await bundleResolvedReactNativeProject(projectDir, {
  platform,
  outDir: projectDir + '/bundle',
});
const { default: App } = await import(bundle.bundlePath);
const root = createFabricRoot({ safeArea, window: { width, height, scale } });
root.render(React.createElement(App));
function flatten(node) {
  return [node, ...node.children.flatMap(flatten)];
}
const frame = async ({ tap, expect }) => {
  function snapshot() {
    const raw = root.getSceneTree();
    if (!raw)
      throw Error(
        'Empty OpenPeach scene. ' +
          root
            .getErrors()
            .map((e) => e.error.message)
            .join(' '),
      );
    const layout = applyReactNativeFlexLayout(computeLayout(raw, viewport), viewport);
    return { layout, nodes: flatten(layout) };
  }
  if (tap) {
    const { nodes } = snapshot();
    const item = nodes
      .filter((n) => n.onPress)
      .reverse()
      .find((n) => {
        const { x, y, width: w, height: h } = n.modelRect;
        return typeof tap === 'string'
          ? n.accessibilityLabel === tap
          : tap.x * width >= x && tap.x * width <= x + w && tap.y * height >= y && tap.y * height <= y + h;
      });
    if (!item) throw Error('No press target at ' + JSON.stringify(tap));
    root.flushSync(() => item.onPress());
  }
  await Bun.sleep(500);
  const { layout, nodes } = snapshot();
  const labels = nodes.map((n) => n.text).filter(Boolean);
  if (expect && !labels.some((l) => l.includes(expect)))
    throw Error('Expected ' + expect + ', saw ' + labels.slice(0, 5).join(' / '));
  const rendered = await renderSceneWithSkia(layout, {
    width,
    height,
    scale: 2,
    backgroundColor: '#ffffff',
    device,
  });
  const buttons = nodes.filter((n) => n.onPress).map((n) => [n.accessibilityLabel, n.modelRect]);
  return {
    labels,
    buttons,
    vectors: nodes.filter((n) => n.vectorDrawList).length,
    png: Buffer.from(rendered.png).toString('base64'),
  };
};
const send = (msg) => process.stdout.write('APPATH ' + JSON.stringify(msg) + '\n');
send({ ready: device.name });
for await (const line of createInterface({ input: process.stdin })) {
  try {
    send(await frame(JSON.parse(line)));
  } catch (e) {
    send({ error: e.message });
  }
}
root.unmount();
process.exit(0);
