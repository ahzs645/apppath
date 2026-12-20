// Run under Bun using the matching Swift + SwiftWasm SDK. Compile only the named component.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { checkout } from './sources.js';
import { instantiateSwiftWasmApp } from '../.runtimes/openpeach/packages/core/src/swiftwasm-runtime.ts';
import { renderSwiftUISceneWithSkia } from '../.runtimes/openpeach/packages/core/src/swiftui-project-runtime.ts';
import { resolveDevicePreset } from '../.runtimes/openpeach/packages/core/src/device-presets.ts';
import { buildSwiftWasmProjectAsync } from '../.runtimes/openpeach/packages/core/src/swiftwasm-builder.ts';

const op = checkout('openpeach'),
  tc = checkout('tcger');
for (const app of [op, tc])
  if (app.git('rev-parse', 'HEAD') !== app.source.revision)
    throw Error('Review the source pin for ' + app.source.name);
const base = resolve('dist/empty-binder');
const dir = join(base, 'Source');
await mkdir(dir, { recursive: true });
const dashboard = await readFile(
  join(tc.cwd, 'mobile-apps/ios/TCGer/TCGer/Views/DashboardView.swift'),
  'utf8',
);
const index = dashboard.indexOf('private struct EmptyStateView');
if (index < 0) throw Error('No dashboard empty state found');
const view = dashboard.slice(index);
await writeFile(
  join(dir, 'BinderApp.swift'),
  `import SwiftUI
// OpenPeach Embedded SDK lacks Text.fontWeight. This view uses it once on the title2 label.
extension Text {
  func fontWeight(_ weight: Font.Weight) -> Text { self.font(.system(size: 22, weight: weight)) }
}
${view}
struct BinderRoot: View {
  var body: some View { EmptyStateView() }
}
@main
struct BinderApp: App {
  var body: some Scene { WindowGroup { BinderRoot() } }
}
`,
);
const wasmPath =
  process.argv[2] ||
  (
    await buildSwiftWasmProjectAsync(dir, {
      workspaceRoot: resolve(op.cwd),
      embeddedMode: 'force',
      outWasmPath: join(base, 'EmptyBinder.wasm'),
    })
  ).wasmPath;
const device = resolveDevicePreset('iphone-17-pro');
const handle = await instantiateSwiftWasmApp({
  wasmBytes: await readFile(wasmPath),
  device: 'iphone-17-pro',
});
const { sceneInput } = await renderSwiftUISceneWithSkia({ handle, resolveImage: () => null }, null, {
  device,
  pngOutPath: join(base, 'preview.png'),
  mapTileCacheDir: join(base, 'maps'),
  offlineMapOnly: true,
});
const scene = JSON.stringify(sceneInput);
await writeFile(join(base, 'scene.json'), scene);
if (!scene.includes('No Binders Yet') || !scene.includes('Create your first binder'))
  throw Error('The scene did not include both labels');
console.log('Both dashboard labels found. Check dist/empty-binder/preview.png for layout and icon fidelity.');
