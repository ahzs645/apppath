// Use the exact scanners shipped by OpenPeach. Missing framework shims are risk flags,
// not compiler errors, since some imports can be conditional or stripped by a builder.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { scanSwiftUIProject } from '../.runtimes/openpeach/packages/core/src/swiftui-project-scanner.ts';
import { analyzeEmbeddedSwiftEligibility } from '../.runtimes/openpeach/packages/core/src/swiftwasm-embedded.ts';
import { scanAndroidProject } from '../.runtimes/openpeach/packages/android/src/project-scanner.ts';
import { checkout } from './sources.js';
const shimNames = readdirSync('.runtimes/openpeach/swift/OpenPeachSDK/Sources');
for (const [project, apple, android] of [
  ['tcger', 'mobile-apps/ios/TCGer', 'mobile-apps/android'],
  ['pgmaps', 'apps/mobile/modules', 'apps/mobile/modules'],
]) {
  const { cwd, source, git } = checkout(project);
  if (git('rev-parse', 'HEAD') !== source.revision) throw Error('Sync ' + project + ' before checking');
  const scan = scanSwiftUIProject(join(cwd, apple));
  const sources = scan.swiftSources.map((path) => ({ path, content: readFileSync(path, 'utf8') }));
  const e = analyzeEmbeddedSwiftEligibility(sources);
  const droid = scanAndroidProject(join(cwd, android));
  console.log(
    JSON.stringify(
      {
        project,
        revision: source.revision,
        swift: {
          files: scan.swiftSources.length,
          entry: scan.entryKind,
          app: scan.appStructName,
          root: scan.rootViewName,
          embeddedEligible: e.eligible,
          importsWithoutMatchingSdkFolder: e.detectedImports.filter((i) => !shimNames.includes(i)),
        },
        compose: droid ? { files: droid.kotlinFiles.length, entry: droid.entryPoint?.relativePath } : null,
      },
      null,
      2,
    ),
  );
}
