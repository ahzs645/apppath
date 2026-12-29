// PGMaps 125fe8ab references this Hart revision. Borrow its tutorial and
// mini-map window while retaining the pinned ride physics and start choice.
import { createHash } from 'node:crypto';
import { readFileSync as read } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const hartRevision = '197dfe39712c9b68f26ba55bb62df2827a7b55fa';
const hashes = {
  'src/game/rideSchool.ts': 'e515a23bbbecfa08d688867c09d61895d1cebfaca70f9f2fb0b7b144047bacf0',
  'src/game/minimapWindow.ts': 'd3aef78d8ff744a732c4e391518f132e34ed1a6f365a558017af2d02298847d7',
  'src/game/rideView.ts': '54b699a8935deef3b0cec5c337c4b3af57408a1abad262a6f4de8cb34f94e1d2',
  LICENSE: '9a36d770fd314ec2c0d70e38385287de2007025662e3a4955b33d35924179903',
};
export const rideFiles = Object.keys(hashes);

export function verifyRideFile(file, bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== hashes[file])
    throw Error('Check the Hart ride source in ' + file);
}

function section(code, start, end) {
  const a = code.indexOf(start),
    b = code.indexOf(end);
  if (a < 0 || b <= a || a !== code.lastIndexOf(start) || b !== code.lastIndexOf(end))
    throw Error('Check Hart RideView section ' + start);
  return code.slice(a, b);
}

function updateRide(source, next) {
  function edit(from, to) {
    const count = typeof from === 'string' ? source.split(from).length - 1 : source.match(from)?.length;
    if (count !== 1) throw Error('Check Hart RideView at ' + from);
    source = source.replace(from, () => to);
  }
  const copy = (a, b) => edit(section(source, a, b), section(next, a, b));
  edit("type SchoolStep = 'steer' | 'jump' | 'tuck';", '');
  edit(/^const SCHOOL_ORDER: SchoolStep\[\] = .*\nconst SCHOOL_CONTENT: .* = \{\n(?:  .*\n){3}\};\n\n/gm, '');
  copy('  private readonly schoolSteps:', '  private spawn:');
  edit('      this.schoolSteps.tuck = false;', '      this.schoolSteps.tuck = false;\n      this.stood = 0;');
  copy('  private updateSchoolUi()', '  private markSchoolDone()');
  copy("      if (input.tuck) this.markSchoolStep('tuck');", '    // Boost meter');

  // The new window uses the same scale and map renderer. Everything after
  // drawImage, including the rider, lift sign and north badge, stays local.
  copy('  private minimapStill:', '  private readonly ground: RideGround;');
  copy('  private buildMinimapStill(', '    // Where the best time down this run was by now.');
  edit(
    section(source, "    let gear: Gear = 'board';", '    this.setGear(gear);\n    try {'),
    '    const gear = initialRideGear(container);\n',
  );
  return (
    `import {initialRideGear} from 'apppath-ride-gear';
import {mapWindow, type MapWindow} from 'apppath-ride-minimap';
import {SCHOOL_ORDER, schoolTip, stoodFor, type SchoolStep} from 'apppath-ride-school';
` + source
  );
}

export function installRideSchool(build, repo, reader) {
  const view = join(repo, 'vendor/hart-ski-hill/src/game/rideView.ts');
  const dir = join(reader, 'vendor/hart-ski-hill');
  const checked = (file) => {
    const bytes = read(join(dir, file));
    verifyRideFile(file, bytes);
    return bytes.toString('utf8');
  };
  build.onResolve({ filter: /^apppath-ride-gear$/ }, () => ({
    path: fileURLToPath(new URL('./ride-gear.js', import.meta.url)),
  }));
  build.onResolve({ filter: /^apppath-ride-(school|minimap)$/ }, ({ path }) => ({
    path: path === 'apppath-ride-school' ? 'src/game/rideSchool.ts' : 'src/game/minimapWindow.ts',
    namespace: 'hart-ride',
  }));
  build.onLoad({ filter: /.*/, namespace: 'hart-ride' }, ({ path }) => ({
    contents: '/*!\n' + checked('LICENSE') + '\n*/\n' + checked(path),
    loader: 'ts',
  }));
  build.onLoad({ filter: /\/hart-ski-hill\/src\/game\/rideView\.ts$/ }, ({ path }) => {
    if (path === view)
      return { contents: updateRide(read(path, 'utf8'), checked('src/game/rideView.ts')), loader: 'ts' };
  });
}
