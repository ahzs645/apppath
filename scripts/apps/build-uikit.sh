#!/usr/bin/env bash
# Swift 6.4.4 and swift-6.4.4-RELEASE_wasm. All generated files stay in disposable directories.
set -euo pipefail
root="$PWD"
ref=987c6bd89042acd31d147f297898a1fbb6a173c6
dir="$root/.runtimes/mobile-uikit"
if [[ ! -d "$dir/.git" ]]; then
  git init -q "$dir"
  git -C "$dir" fetch --depth=1 https://github.com/iamcgn/swiftui-web.git "$ref"
  git -C "$dir" checkout -q --detach "$ref"
fi
[[ "$(git -C "$dir" rev-parse HEAD)" == "$ref" ]] || { echo 'Check mobile UIKitWeb revision' >&2; exit 1; }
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
