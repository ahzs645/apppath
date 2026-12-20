// Copy selected unmodified, portable Swift sources and XCTest files to an isolated Swift package.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { checkout } from './sources.js';

const scratch = await mkdtemp(join(tmpdir(), 'apppath-swift-'));
try {
  const tc = checkout('tcger'),
    pg = checkout('pgmaps');
  for (const app of [tc, pg]) {
    if (app.git('rev-parse', 'HEAD') !== app.source.revision)
      throw Error('Sync ' + app.source.name + ' first.');
  }
  const root = tc.cwd + '/mobile-apps/ios/TCGer';
  const write = async (path, s) => writeFile(join(scratch, path), s);
  for (const dir of [
    'Sources/TCGer',
    'Sources/zlib',
    'Sources/Field',
    'Tests/TCGerTests',
    'Tests/FieldTests',
  ]) {
    await mkdir(join(scratch, dir), { recursive: true });
  }
  await write(
    'Package.swift',
    `// swift-tools-version: 6.2
import PackageDescription
let package = Package(name: "AppPathChecks",targets:[
  .target(name:"TCGer"),
  .systemLibrary(name:"zlib"),
  .target(name:"Field",dependencies:["zlib"]),
  .testTarget(name:"TCGerTests",dependencies:["TCGer"]),
  .testTarget(name:"FieldTests",dependencies:["Field"])
], swiftLanguageModes: [.v5])
`,
  );
  await write(
    'Sources/zlib/module.modulemap',
    'module zlib [system] { header "shim.h" link "z" export * }\n',
  );
  await write('Sources/zlib/shim.h', '#include <zlib.h>\n');
  for (const path of ['CardScanner/AutomaticCaptureRearmGate', 'Models/CardRarityRank']) {
    const file = path.split('/').pop();
    await copyFile(join(root, 'TCGer', path + '.swift'), join(scratch, 'Sources/TCGer', file + '.swift'));
    await copyFile(
      join(root, 'TCGerTests', file + 'Tests.swift'),
      join(scratch, 'Tests/TCGerTests', file + 'Tests.swift'),
    );
  }
  await copyFile(
    join(pg.cwd, 'apps/mobile/modules/map-data/ios/MapGzip.swift'),
    join(scratch, 'Sources/Field/MapGzip.swift'),
  );
  const data = Buffer.alloc(3 * 66000);
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(i / 66000) + 1;
  const single = gzipSync(data).toString('base64');
  const joined = Buffer.concat([
    gzipSync(data.subarray(0, 100000)),
    gzipSync(data.subarray(100000)),
  ]).toString('base64');
  await write(
    'Tests/FieldTests/MapGzipTests.swift',
    `import XCTest
@testable import Field
final class MapGzipTests: XCTestCase {
    let single = Data(base64Encoded: "${single}")!
    let joined = Data(base64Encoded: "${joined}")!
    func testDecode() throws {
        let expected = Data(repeating: 1, count: 66000) + Data(repeating: 2, count: 66000) + Data(repeating: 3, count: 66000)
        XCTAssertEqual(try MapGzip.decode(single, stride: 0, bands: 0, keep: []), expected)
    }
    func testKeepBandsAcrossChunkAndMemberBoundaries() throws {
        let expected = Data(repeating: 1, count: 66000) + Data(repeating: 3, count: 66000)
        for blob in [single, joined] {
            XCTAssertEqual(try MapGzip.decode(blob, stride: 66000, bands: 3, keep: [0,2]), expected)
        }
    }
    func testBadBands() {
        for keep in [[],[2,1],[1,1],[-1],[3]] {
            XCTAssertThrowsError(try MapGzip.decode(single, stride: 66000, bands: 3, keep: keep))
        }
    }
    func testTruncatedMemberAndWrongSize() {
        XCTAssertThrowsError(try MapGzip.decode(single.dropLast(), stride: 66000, bands: 3, keep: [0]))
        XCTAssertThrowsError(try MapGzip.decode(single, stride: 66001, bands: 3, keep: [0]))
    }
}
`,
  );
  execFileSync('swift', ['test', '--jobs', '2'], { cwd: scratch, stdio: 'inherit' });
} finally {
  await rm(scratch, { recursive: true, force: true });
}
