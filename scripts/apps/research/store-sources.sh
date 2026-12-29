#!/usr/bin/env bash
# Fetch the two submission revisions into independent, ignored checkouts.
# An empty destination is expected. Never change an existing checkout.
set -euo pipefail
cd "$(dirname "$0")/../../.."
root="${STORE_SOURCES:-.sources/store}"
checkout() {
  local folder="$1" repo="$2" rev="$3"
  if [[ ! -e "$folder/.git" ]]; then
    if [[ -e "$folder" ]] && [[ -n "$(ls -A "$folder")" ]]; then
      echo "Choose a new STORE_SOURCES folder. $folder is in use." >&2
      exit 1
    fi
    git clone --no-checkout --depth 1 --filter=blob:none "https://github.com/$repo.git" "$folder"
    git -C "$folder" sparse-checkout set --no-cone --stdin
    git -C "$folder" fetch --depth 1 origin "$rev"
    git -C "$folder" checkout --detach "$rev"
  fi
  if [[ "$(git -C "$folder" rev-parse HEAD)" != "$rev" ]]; then
    echo "$folder must be at $rev" >&2
    exit 1
  fi
}
mode="${1:-all}"
if [[ "$mode" != all && "$mode" != pgmaps && "$mode" != tcger ]]; then
  echo "Usage: bash scripts/apps/research/store-sources.sh [pgmaps|tcger|all]" >&2
  exit 1
fi
if [[ "$mode" != tcger ]]; then
  pg="$root/pgmaps"
  checkout "$pg" ahzs645/PGMaps cc47218bb5dc6964a7951251892544f2ea43ed3d <<'PATHS'
/apps/mobile/
!/apps/mobile/assets/**
/public/field/sample.pgmaps.zip
/src/
/packages/legal-rules/spatial/
/packages/map-apps/
/public/media/
/scripts/indoor-maps/
/standalone/atlas/src/
/packages/geo-toolkit
/vendor/spinnerwheel
/.gitmodules
PATHS
  git -C "$pg" submodule update --init --depth 1 packages/geo-toolkit vendor/spinnerwheel
  checkout "$pg/vendor/bcdatamapper" ahzs645/bcdatamapper 783024e23ff1e1c0272d094814d75cab33780436 <<'PATHS'
/datascrapers/climate/climatedata-ca/bc-climate/
PATHS
  PGMAPS_RELEASE="$pg" node scripts/apps/build.js --store
fi
if [[ "$mode" != pgmaps ]]; then
  checkout "$root/tcger" ahzs645/TCGer 320fdd093431665e543a8b31ff8a112778ecba46 <<'PATHS'
/mobile-apps/ios/TCGer/TCGer/**/*.swift
/mobile-apps/ios/TCGer/TCGer/*.swift
/mobile-apps/ios/TCGer/TCGer/Assets.xcassets/CardBacks/
/mobile-apps/ios/TCGer/TCGer/Assets.xcassets/DemoCards/
/mobile-apps/ios/TCGer/TCGer/Assets.xcassets/AccentColor.colorset/
/mobile-apps/ios/TCGer/TCGer/Assets.xcassets/*Icon.imageset/
/mobile-apps/ios/TCGer/TCGer.xcodeproj/project.pbxproj
/mobile-apps/ios/TCGer/*.plist
/docs/app-store-submission.md
PATHS
  echo "TCGer project in $root/tcger/mobile-apps/ios/TCGer"
fi
