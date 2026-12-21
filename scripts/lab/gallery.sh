#!/usr/bin/env bash
set -euo pipefail
dir=.runtimes/glass/LiquidGlassGallery
mapfile -t files < <(find "$dir" -name '*.swift' | sort)
[[ ${#files[@]} == 42 ]]
swiftc -frontend -parse "${files[@]}"
echo "Parsed ${#files[@]} Swift files. Syntax only."
if [[ ${1:-} != --typecheck ]]; then exit;fi
M=.runtimes/SwiftUIWeb/Examples/AppPathLab/.build/build-cache/StoreMapWeb-release-embedded/scratch/out/Products/Release-webassembly-wasm32
S=$(echo ~/.config/swiftpm/swift-sdks/swift-6.4.2-RELEASE_wasm.artifactbundle/*/wasm32-unknown-wasip1)
[[ -d "$M/SwiftUIWeb.swiftmodule" && -d "$S/WASI.sdk" ]] || { echo "Build dom with Swift 6.4.2 first"; exit 1; }
mkdir -p dist/gallery
: >dist/gallery/results.tsv
for file in "$dir"/Examples/*Example.swift;do
  key=$(basename "$file" .swift)
  helpers=("$dir/Components/DemoComponents.swift")
  for helper in PlaybackAccessory SystemDemoLauncher; do
    if grep -q "$helper" "$file";then helpers+=("$dir/Components/$helper.swift");fi
  done
  log="dist/gallery/$key.log"
  if timeout 100s swiftc -Xfrontend -solver-expression-time-threshold=1500 -target wasm32-unknown-wasip1 -sdk "$S/WASI.sdk" -resource-dir "$S/swift.xctoolchain/usr/lib/swift" -static-stdlib -enable-experimental-feature Embedded -wmo -I "$M" -Xcc "-fmodule-map-file=$M/../../Intermediates.noindex/GeneratedModuleMaps-webassembly-wasm32/CSwiftUIWebBrowserIO.modulemap" -module-alias SwiftUI=SwiftUIWeb -module-alias Foundation=WebFoundation -typecheck "${helpers[@]}" "$file" >"$log" 2>&1;then
    result=pass
  else
    result=$(grep -m1 'error:' "$log" |sed 's/.*error: //' || true)
    result=${result:-inconclusive}
  fi
  printf '%s\t%s\n' "$key" "$result" |tee -a dist/gallery/results.tsv
done
[[ $(wc -l <dist/gallery/results.tsv) == 33 ]]
