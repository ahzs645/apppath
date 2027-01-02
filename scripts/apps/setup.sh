#!/usr/bin/env bash
# Keep these independent of the smaller examples pinned in sources.json.
set -euo pipefail
sources="${MOBILE_SOURCES:-.sources/mobile}"
checkout() {
  local directory="$1" repository="$2" revision="$3"
  shift 3
  if [[ ! -e "$directory/.git" ]]; then
    git clone --no-checkout --depth=1 --filter=blob:none "https://github.com/$repository.git" "$directory"
    git -C "$directory" sparse-checkout set "$@"
    git -C "$directory" fetch --depth=1 origin "$revision"
    git -C "$directory" checkout --detach "$revision"
  fi
  [[ "$(git -C "$directory" rev-parse HEAD)" == "$revision" ]] || { echo "Check revision in $directory" >&2; exit 1; }
}
checkout "$sources/tcger" ahzs645/TCGer 4a67a93699ebf881eafa8128bb114947e2b3d329 apps/mobile packages/client-runtime packages/client-ui packages/api-types
git -C "$sources/tcger" sparse-checkout add mobile-apps/ios/TCGer/TCGerWidgets mobile-apps/ios/TCGer/TCGer/Views mobile-apps/ios/TCGer/TCGer/Models mobile-apps/ios/TCGer/TCGer/Utils mobile-apps/ios/TCGer/TCGer/Services mobile-apps/ios/TCGer/TCGer/Generated mobile-apps/ios/TCGer/TCGer/Assets.xcassets/AccentColor.colorset mobile-apps/ios/TCGer/TCGer/Assets.xcassets/{CardBacks,{MTG,OnePiece,Pokemon,Yugioh}Icon.imageset}
git -C "$sources/tcger" submodule update --init --depth=1 packages/pack-core
checkout "$sources/pgmaps" ahzs645/PGMaps 1032b2d68546f44aa7ca6cf7eab6ef6da0658f36 apps/mobile packages/legal-rules/spatial packages/map-apps public/media scripts/iea-data-centres scripts/indoor-maps src standalone/atlas/src
git -C "$sources/pgmaps" sparse-checkout add public/field
git -C "$sources/pgmaps" submodule update --init --depth=1 packages/geo-toolkit vendor/spinnerwheel vendor/hart-ski-hill vendor/graph-kit
checkout "$sources/pgmaps/vendor/bcdatamapper" ahzs645/bcdatamapper 2adfd95e4ffc314d0a3b8b793d21d0a31223d919 datascrapers/climate/climatedata-ca/bc-climate
checkout .runtimes/glass pchelnikov/Liquid-Glass-Examples 07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc Documentation/Images LiquidGlassGallery
# The 3D phones and watches.
git submodule update --init --depth=1 vendor/devicer
npm ci --ignore-scripts --prefix scripts/apps
