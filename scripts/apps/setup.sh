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
git -C "$sources/tcger" sparse-checkout add mobile-apps/ios/TCGer/TCGer/Views mobile-apps/ios/TCGer/TCGer/Models mobile-apps/ios/TCGer/TCGer/Utils mobile-apps/ios/TCGer/TCGer/Services mobile-apps/ios/TCGer/TCGer/Generated mobile-apps/ios/TCGer/TCGer/Assets.xcassets/AccentColor.colorset mobile-apps/ios/TCGer/TCGer/Assets.xcassets/{MTG,OnePiece,Pokemon,Yugioh}Icon.imageset
git -C "$sources/tcger" submodule update --init --depth=1 packages/pack-core
checkout "$sources/pgmaps" ahzs645/PGMaps b861bd0c742815acb2d022b53928dec94282ca4c apps/mobile packages/legal-rules/spatial packages/map-apps public/media scripts/indoor-maps src standalone/atlas/src
git -C "$sources/pgmaps" sparse-checkout add public/field
# The live project index includes the IEA reader introduced after the pinned
# Expo app. Stage only those upstream modules without touching the checkout.
bash scripts/apps/pgmaps/field-sources.sh
git -C "$sources/pgmaps" submodule update --init --depth=1 packages/geo-toolkit vendor/spinnerwheel vendor/hart-ski-hill
checkout "$sources/pgmaps/vendor/bcdatamapper" ahzs645/bcdatamapper f3789fff947be0dec77d91f9eef2a7bc6540cce5 datascrapers/climate/climatedata-ca/bc-climate
checkout .runtimes/glass pchelnikov/Liquid-Glass-Examples 07ef7a2ca5e1d361a41dc14a076f9f8a2b6ec0bc Documentation/Images LiquidGlassGallery
npm ci --ignore-scripts --prefix scripts/apps
