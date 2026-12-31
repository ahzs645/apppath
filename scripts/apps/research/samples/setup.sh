#!/usr/bin/env bash
# Brings the sample apps and, with "frameworks" or "mac", builds what compile.py checks them
# against. The samples are only read: none of their scripts, plugins or packages run.
#
#   bash scripts/apps/research/samples/setup.sh [frameworks|mac]
set -euo pipefail
root="$PWD"
here="$root/scripts/apps/research/samples"
clones="$root/.sources/samples"
mkdir -p "$clones" "$root/.runtimes/samples"
python3 -I - "$here/projects.json" <<'PY' | while IFS=$'\t' read -r name from commit; do
import json, sys
for p in json.load(open(sys.argv[1])):
    if "folder" not in p:
        print(p["name"], p.get("repo") or p["zip"], p["commit"], sep="\t")
PY
  dir="$clones/$name"
  if [[ "$from" == https://* ]]; then
    [[ -d "$dir" ]] && continue
    zip="$(mktemp)"
    curl -sSfL -o "$zip" "$from"
    python3 -I - "$zip" "$dir" "${commit#sha256:}" <<'PY'
import hashlib, os, sys, zipfile
if hashlib.sha256(open(sys.argv[1], "rb").read()).hexdigest() != sys.argv[3]:
    sys.exit("The archive is not the one that was measured: " + sys.argv[1])
os.mkdir(sys.argv[2])
# Apple's archive has a Git folder, which could hold settings that run something.
with zipfile.ZipFile(sys.argv[1]) as z:
    z.extractall(sys.argv[2], [n for n in z.namelist() if ".git/" not in n])
PY
    rm "$zip"
  else
    [[ -d "$dir/.git" ]] || git init -q "$dir"
    [[ "$(git -C "$dir" rev-parse -q --verify HEAD || true)" == "$commit" ]] && continue
    GIT_LFS_SKIP_SMUDGE=1 git -C "$dir" fetch -q --depth=1 "https://github.com/$from.git" "$commit"
    GIT_LFS_SKIP_SMUDGE=1 git -C "$dir" -c core.hooksPath=/dev/null checkout -q --force --detach "$commit"
  fi
  echo "$name"
done
[[ "${1:-}" == frameworks || "${1:-}" == mac ]] || exit 0

# UIKitWeb and SwiftUIWeb as build-uikit.sh has them, in a checkout of our own.
ref="$(sed -n 's/^ref=//p' "$root/scripts/apps/build-uikit.sh")"
dir="$root/.runtimes/samples/web-framework"
[[ -d "$dir/.git" ]] || git init -q "$dir"
patch="$(cat "$root"/scripts/apps/uikit/patches/*.patch)"
if [[ "$(git -C "$dir" rev-parse -q --verify HEAD || true)" != "$ref" || "$patch" != "$(cat "$dir/.git/apppath.patch" 2>/dev/null)" ]]; then
  git -C "$dir" cat-file -e "$ref^{commit}" 2>/dev/null ||
    git -C "$dir" fetch -q --depth=1 https://github.com/iamcgn/swiftui-web.git "$ref"
  git -C "$dir" checkout -q --force --detach "$ref"
  git -C "$dir" clean -qfd -e Examples/SampleCheck
  printf '%s\n' "$patch" | git -C "$dir" apply --whitespace=nowarn
  printf '%s\n' "$patch" > "$dir/.git/apppath.patch"
fi
# With Xcode alone: the same frameworks as Mac modules, for compile.py --mac. Apple's own
# Foundation and the like stand in for the ones that the browser needs.
if [[ "$1" == mac ]]; then
  package="$dir/Examples/SampleCheckMac"
  mkdir -p "$package/Sources/SampleCheck"
  grep -v 'package: "Shadows"\|package(name: "Shadows"\|JavaScriptKit\|linkerSettings' "$here/Package.swift" |
    sed 's/\(defaultIsolation(MainActor.self)\]\),/\1)/' > "$package/Package.swift"
  {
    sed -n 's/.*\.product(name: "\([A-Za-z]*\)".*/import \1/p' "$package/Package.swift"
    echo '@main struct Main { static func main() {} }'
  } > "$package/Sources/SampleCheck/Main.swift"
  # Two files use what only swift.org's compiler shows. Stand-ins do for a type check, and go
  # again afterwards.
  core="$dir/Sources/SwiftUIWebCore"
  trap 'rm -f "$core/MacCheck.swift"; git -C "$dir" checkout -q -- Sources/SwiftUIWebCore/Runtime/{TupleReflection,DynamicPropertyFields}.swift' EXIT
  cp "$here/MacCheck.swift" "$core/"
  sed -i '' 's/^@_spi(Reflection) import Swift/import Swift/' "$core"/Runtime/{TupleReflection,DynamicPropertyFields}.swift
  cd "$package"
  swift build --scratch-path .build --target SampleCheck
  exit
fi
package="$dir/Examples/SampleCheck"
mkdir -p "$package/Sources/SampleCheck"
cp "$here/Package.swift" "$root/scripts/apps/uikit/Package.resolved" "$package/"
{
  sed -n 's/.*\.product(name: "\([A-Za-z]*\)".*/import \1/p' "$here/Package.swift"
  echo '@main struct Main { static func main() {} }'
} > "$package/Sources/SampleCheck/Main.swift"
# About ten minutes on four cores the first time.
cd "$package"
swift build --disable-automatic-resolution --swift-sdk swift-6.4.4-RELEASE_wasm --scratch-path .build/wasm -c release \
  -Xswiftc -Osize -Xswiftc -Xfrontend -Xswiftc -disable-incremental-llvm-codegen \
  -Xswiftc -Xfrontend -Xswiftc -internalize-at-link -j 2 --target SampleCheck
