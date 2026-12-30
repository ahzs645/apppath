#!/usr/bin/env bash
# Swift 6.4.4 and swift-6.4.4-RELEASE_wasm. All generated files stay in disposable directories.
set -euo pipefail
root="$PWD"
ref=46bd8402fa113ff47eda08cf617eb8f2b33592f1
dir="$root/.runtimes/mobile-uikit"
[[ -d "$dir/.git" ]] || git init -q "$dir"
# Changes to the framework itself live here as patches. Start from the pinned
# files so that an edited patch replaces its previous version, and leave the
# modification times alone when nothing changed.
patches="$(cat "$root"/scripts/apps/uikit/patches/*.patch)"
if [[ "$(git -C "$dir" rev-parse -q --verify HEAD || true)" != "$ref" || "$patches" != "$(cat "$dir/.git/apppath.patch" 2>/dev/null)" ]]; then
  if [[ -f "$dir/.git/apppath.patch" ]]; then
    # Files which the previous patch added are unknown to git.
    git -C "$dir" apply --numstat "$dir/.git/apppath.patch" | cut -f3 |
      while read -r file; do git -C "$dir" ls-files --error-unmatch "$file" >/dev/null 2>&1 || rm -f "$dir/$file"; done
    rm "$dir/.git/apppath.patch"
  fi
  git -C "$dir" cat-file -e "$ref^{commit}" 2>/dev/null ||
    git -C "$dir" fetch -q --depth=1 https://github.com/iamcgn/swiftui-web.git "$ref"
  git -C "$dir" checkout -q --force --detach "$ref"
  printf '%s\n' "$patches" > "$dir/.git/apppath.next"
  git -C "$dir" apply --whitespace=nowarn "$dir/.git/apppath.next"
  mv "$dir/.git/apppath.next" "$dir/.git/apppath.patch"
fi
sources="$(realpath "${MOBILE_SOURCES:-.sources/mobile}")"
ios="$sources/tcger/mobile-apps/ios/TCGer/TCGer"
pkg=Examples/AppPathUIKit
src="$pkg/Sources"
cd "$dir"
mkdir -p "$src/AppPathUIKit" "$src/TCGerIOS"
cp "$root/scripts/apps/uikit/Package."{swift,resolved} "$pkg/"
cp "$root/scripts/apps/uikit/"{Bridge,MapControls}.swift "$src/AppPathUIKit/"
python3 "$root/scripts/apps/uikit/stage-tabs.py" \
  "$sources/pgmaps/apps/mobile/modules/map-tabs/ios/MapTabsModule.swift" \
  "$src/AppPathUIKit/MapTabsView.swift"
cp "$root/scripts/apps/ios/App.swift" "$src/TCGerIOS/"
python3 "$root/scripts/apps/ios/stage.py" "$ios" "$src/TCGerIOS"
# Use UIKitWeb's own canvas decoder for the inline controls too.
cp Packages/WebGraphics/Sources/WebGraphicsCanvas/PainterScript.swift "$src/AppPathUIKit/"
build_product() {
  local product="$1" out="$root/dist/pages/lab/$2"
  local bundle="$pkg/.build/wasm/plugins/PackageToJS/outputs/Package"
  bash scripts/build-wasm.sh "$pkg" --product "$product"
  mkdir -p "$out"
  cp -Rf "$bundle/"{index.js,instantiate.js,runtime.js,platforms,assets,"$product.wasm"} "$out/"
  cp -f LICENSE NOTICE "$out/"
  install -m644 "$pkg/.build/wasm/checkouts/JavaScriptKit/LICENSE" "$out/JavaScriptKit-LICENSE.txt"
  bash "$root/scripts/lab/localize.sh" "$root" "$out"
  python3 "$root/scripts/lab/compact.py" "$out/$product.wasm"
}
if [[ ${1:-all} != ios ]]; then build_product AppPathUIKit mobile/uikit; fi
if [[ ${1:-all} != bridge ]]; then
  python3 "$root/scripts/apps/uikit/shadow-bounds.py" Packages/WebGraphics/Sources/WebGraphicsCanvas/PainterGLScript.swift
  build_product TCGerIOS tcger-ios
  cp "$root/scripts/apps/ios/index.html" "$root/dist/pages/lab/tcger-ios/"
fi
