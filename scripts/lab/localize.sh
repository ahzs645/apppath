#!/usr/bin/env bash
set -euo pipefail
shim="$1/node_modules/@bjorn3/browser_wasi_shim"
"$1/node_modules/.bin/esbuild" "$shim/dist/index.js" --bundle --format=esm --outfile="$2/platforms/wasi.js"
cp "$shim"/LICENSE-* "$2/platforms/"
# The sed of a Mac needs a name for its copy.
sed -i.bak 's|https://cdn.jsdelivr.net/npm/@bjorn3/browser_wasi_shim@0.4.1/+esm|./wasi.js|' "$2/platforms/browser.js"
rm "$2/platforms/browser.js.bak"
! grep -q cdn.jsdelivr "$2/platforms/browser.js"
