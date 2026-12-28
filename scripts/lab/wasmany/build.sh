#!/usr/bin/env bash
# Compile a worker in the pinned Go module. Reuse the Web Sim pane's exact executable.
set -euo pipefail
rev=4e0d40506dbe38a52ea7e83beb7a044ce7b24a46
dir=.runtimes/wasmany
src="$PWD/scripts/lab/wasmany"
out="$PWD/dist/pages/lab/wasmany"
mkdir -p "$out"
if [[ ! -d "$dir/.git" ]]; then
  git init -q "$dir"
  git -C "$dir" fetch --depth 1 https://github.com/felix021/wasmany.git "$rev"
  git -C "$dir" checkout --detach -q "$rev"
fi
[[ "$(git -C "$dir" rev-parse HEAD)" == "$rev" ]] || { echo 'Check WasmAny revision' >&2; exit 1; }
python3 - "$out" <<'PY'
import pathlib, plistlib, sys, zipfile
out = pathlib.Path(sys.argv[1])
info = dict(CFBundleExecutable="Records", CFBundleIdentifier="local.apppath.records",
            CFBundleName="Records", CFBundlePackageType="APPL")
with zipfile.ZipFile(out/"Records.ipa", "w") as archive:
    archive.writestr(zipfile.ZipInfo("Payload/Records.app/Info.plist"), plistlib.dumps(info))
    archive.writestr(zipfile.ZipInfo("Payload/Records.app/Records"), (out.parent/"objc/Records.bin").read_bytes())
PY
cp "$dir/LICENSE" "$out/"
cp "$(go env GOROOT)/LICENSE" "$out/Go-LICENSE.txt"
cp "$(go env GOROOT)/lib/wasm/wasm_exec.js" "$out/"
(cd "$dir" && GOOS=js GOARCH=wasm go build -trimpath -ldflags="-s -w" -o "$out/records.wasm" "$src/records.go")
gzip -9nf "$out/records.wasm"
cp "$src/index.html" "$src/worker.js" "$out/"
