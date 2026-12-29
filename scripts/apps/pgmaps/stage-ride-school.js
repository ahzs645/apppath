// Setup only. A second run works offline and checks the same bytes again.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { hartRevision, rideFiles, verifyRideFile } from './ride-school-loader.js';

const [reader, gitlink] = process.argv.slice(2);
if (!reader || gitlink !== hartRevision) throw Error('Check the Hart revision referenced by PGMaps Field');
const origin = 'https://raw.githubusercontent.com/ahzs645/hart-ski-hill/' + hartRevision + '/';
for (const file of rideFiles) {
  const path = join(reader, 'vendor/hart-ski-hill', file);
  const present = existsSync(path);
  const bytes = present
    ? readFileSync(path)
    : execFileSync('curl', [
        '--fail',
        '--silent',
        '--show-error',
        '--retry',
        '2',
        '--max-time',
        '30',
        origin + file,
      ]);
  verifyRideFile(file, bytes);
  if (!present) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes, { flag: 'wx' });
  }
}
