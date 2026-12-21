#!/usr/bin/env bash
# Run from the AppPath root. Only write to disposable build directories.
set -euo pipefail
root="$PWD"
out="$root/dist/pages/lab"
mode="${1:?choose dom, gallery, canvas, cross, uikit or web-sim}"
mkdir -p "$out"
runtime() {
  local dir="$root/.runtimes/$1"
  if [[ ! -d "$dir/.git" ]]; then
    git init -q "$dir"
    git -C "$dir" fetch --depth 1 "https://github.com/$2.git" "$3"
    git -C "$dir" checkout -q --detach FETCH_HEAD
  fi
  [[ "$(git -C "$dir" rev-parse HEAD)" == "$3" ]] || { echo "Wrong revision for $dir"; exit 1; }
}
runtime glass pchelnikov/Liquid-Glass-Examples 07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc
glass="$root/.runtimes/glass/LiquidGlassGallery"
views(){
  cp "$root/scripts/lab/ContentView.swift" "$1/"
  cp "$glass/Examples/ButtonStylesExample.swift" "$1/"
  sed -n '/^struct DemoBackdrop: View {/,/^}/p' "$glass/Components/DemoComponents.swift" > "$1/Backdrop.swift"
  sed -i '1i import SwiftUI' "$1/Backdrop.swift"
}
prepare_host(){
  runtime lab-syntax swiftlang/swift-syntax 79e4b74a295b6eb74a8b585e3a39d29e70c1dbd1
  local js=cadafdcf9a1946ed60dfd22407e7e8dd189920e8
  if [[ $mode == cross ]]; then js=3f1087cef530810433807cee73a132546c62dc98; fi
  runtime "lab-js-$mode" swiftwasm/JavaScriptKit "$js"
  python3 scripts/lab/toolchain.py "$mode"
  cd ".runtimes/host-$mode/$1"
}
case "$mode" in
  dom|gallery)
    runtime SwiftUIWeb Vitorsilveira31/SwiftUIWeb bd9bd8287b2597637bb01768f12466cdc3634d6c
    python3 scripts/lab/toolchain.py dom
    export SWIFTUIWEB_LOWERING_TOOL="$root/.runtimes/host-dom/lower"
    cd .runtimes/SwiftUIWeb
    pkg=Examples/AppPathLab
    if [[ $mode == gallery ]]; then pkg=Examples/AppPathGallery; fi
    mkdir -p "$pkg/Web/Resources" "$pkg/Sources/StoreMap"
    cp Examples/StoreMap/Package.swift "$pkg/"
    if [[ $mode == gallery ]]; then
      bash "$root/scripts/lab/gallery-views.sh" "$root" "$glass" "$pkg/Sources/StoreMap"
    else
      views "$pkg/Sources/StoreMap"
    fi
    echo 'import SwiftUI
public struct LabRoot: View {
    public init() {}
    public var body: some View { ContentView() }
}' > "$pkg/Sources/StoreMap/LabRoot.swift"
    sed s/StoreMapRootView/LabRoot/ Examples/StoreMap/Web/StoreMapWebApp.swift > "$pkg/Web/App.swift"
    swift Tools/swiftuiweb-run.swift --path "$pkg" --product StoreMapWeb --build-only --release-profile fast
    src="$pkg/.build/browser/StoreMapWeb"
    ;;
  canvas|uikit)
    runtime swiftui-web iamcgn/swiftui-web 2e19cf19e229dbc51057ecb06789b9f3c21bde5f
    prepare_host swiftui-web
    pkg=Examples/Lab-$mode
    mkdir -p "$pkg"
    if [[ $mode == canvas ]]; then
      cp Examples/Counter/{Package.swift,Package.resolved,index.html} "$pkg/"
      mkdir -p "$pkg/Sources/Counter"
      sed '/^struct ContentView/,$d' Examples/Counter/Sources/Counter/CounterApp.swift > "$pkg/Sources/Counter/App.swift"
      views "$pkg/Sources/Counter"
      # This revision paints SwiftUI overlays without registering their hit targets.
      sed -i 's/DemoBackdrop().frame(height: 280).overlay {/ZStack {\n                DemoBackdrop().frame(height: 280)/' "$pkg/Sources/Counter/ButtonStylesExample.swift"
    else
      cp -r Examples/UIKitSettings/{Package.swift,Package.resolved,index.html,Sources} "$pkg/"
      target="$pkg/Sources/UIKitSettings/AppDelegate.swift"
      cp "$root/scripts/lab/UIKit.swift" "$target"
      sed -n -e "/    func makeUIView/,/^    }/p" -e "/    private func makeSurface/,\$p" "$glass/Examples/UIKitIntegrationExample.swift" | sed "s/makeUIView(context: Context)/makeControls()/" >> "$target"
    fi
    export SWIFTUIWEB_WASM_SDK=swift-6.4.2-RELEASE_wasm
    bash scripts/build-wasm.sh "$pkg"
    src="$pkg/.build/wasm/plugins/PackageToJS/outputs/Package"
    ;;
  cross)
    runtime crossswift crossswift/crossswift 8f7c357b076e4d83e3db6aaf041df09d02a039b6
    prepare_host crossswift
    mkdir -p build/Lab
    # Omit unused demo asset catalogs (generated Bundle clashes with Wasm Foundation).
    cp -r Examples/XcodeDemo/XcodeDemo.xcodeproj build/Lab/
    mkdir -p build/Lab/XcodeDemo
    cp Examples/XcodeDemo/XcodeDemo/XcodeDemoApp.swift build/Lab/XcodeDemo/
    sed -i '/Begin XCRemoteSwiftPackageReference/,/End XCSwiftPackageProductDependency/d; /FluentIcons/d; /fluentui-system-icons/d' build/Lab/XcodeDemo.xcodeproj/project.pbxproj
    sed '/#if !PORTABLE/,/#endif/{ /#else/,/#endif/{ /#/!p; }; d; }' "$root/scripts/lab/ContentView.swift" > build/Lab/XcodeDemo/ContentView.swift
    swift run crossxcodebuild -project build/Lab/XcodeDemo.xcodeproj -scheme XcodeDemo -configuration Release -destination generic/platform=Wasm -derivedDataPath build/Products build
    src=build/Products/Build/Products/Release/XcodeDemo
    ;;
  web-sim)
    runtime lab-web-sim nearbycoder/web-sim 216901bc9a1c1d0868762066f3cd1d8b698ca423
    cd .runtimes/lab-web-sim
    npm ci
    node --test tests/ios26*.mjs
    bash "$root/scripts/lab/guest.sh" "$root"
    mkdir -p "$out/paint"
    cp "$root/scripts/lab/paint.html" "$out/paint/index.html"
    cp LICENSE "$out/paint/"
    "$root/node_modules/.bin/esbuild" "$root/scripts/lab/paint.js" --bundle --outfile="$out/paint/paint.js"
    exit ;;
  *) exit 2 ;;
esac
mkdir -p "$out/$mode"
cp -rf "$src/." "$out/$mode/"
if [[ $mode == cross ]]; then
  cp "$root"/node_modules/@bjorn3/browser_wasi_shim/LICENSE-* "$out/$mode/app/"
fi
if [[ $mode == canvas || $mode == uikit ]]; then
  cp NOTICE "$out/$mode/"
  bash "$root/scripts/lab/localize.sh" "$root" "$out/$mode"
  sed 's|.build/wasm/plugins/PackageToJS/outputs/Package/||' "$pkg/index.html" > "$out/$mode/index.html"
fi
cp LICENSE "$out/$mode/"
cp "$root/.runtimes/glass/LICENSE" "$out/$mode/Glass-LICENSE.txt"
if [[ $mode == dom || $mode == gallery ]]; then
  rm -f "$out/$mode/index.html.br" "$out/$mode/index.html.gz"
  cp THIRD_PARTY_NOTICES.md "$out/$mode/"
  cp -r LICENSES "$out/$mode/"
  sed -i 's|<base href="/">|<base href="./">|' "$out/$mode/index.html"
else
  cp -f "../JavaScriptKit/LICENSE" "$out/$mode/JavaScriptKit-LICENSE.txt"
fi
case "$mode" in
  canvas) python3 "$root/scripts/lab/compact.py" "$out/canvas/Counter.wasm" ;;
  uikit) python3 "$root/scripts/lab/compact.py" "$out/uikit/UIKitSettings.wasm" ;;
  cross) python3 "$root/scripts/lab/compact.py" "$out/cross/app/XcodeDemo.wasm" ;;
esac
