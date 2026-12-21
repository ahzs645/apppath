#!/usr/bin/env bash
set -euo pipefail
# Run from the pinned web-sim checkout after npm ci.
root=$1
dest="$root/dist/pages/lab/objc"
mkdir -p "$dest"
node --input-type=module - "$root/scripts/lab/Records.m" "$dest/Records.bin" <<'JS'
import {compileUIKit} from './scripts/build-uikit.mjs';
import {writeFileSync} from 'node:fs';
writeFileSync(process.argv[3],await compileUIKit(process.argv[2]));
JS
cp public/ios.wasm LICENSE "$root/scripts/lab/Records.m" "$dest/"
cp "$root/scripts/lab/objc.html" "$dest/index.html"
cp node_modules/@alexaltea/unicorn-js/dist/unicorn_aarch64.js "$dest/unicorn.js"
"$root/node_modules/.bin/esbuild" "$root/scripts/lab/guest.js" --bundle --format=esm --outfile="$dest/guest.js"
node scripts/release/notices.mjs --out dist --node-version v26.15.1 --source
cp dist/THIRD-PARTY-NOTICES.txt dist/unicorn-js-2.1.4-source.tar.gz "$dest/"
