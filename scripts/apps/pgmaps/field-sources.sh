#!/usr/bin/env bash
# Keep the pinned mobile app and stage specific upstream additions.
# Never download project data as a side effect of a public site build.
set -euo pipefail
repo="${MOBILE_SOURCES:-.sources/mobile}/pgmaps"
reader="${PGMAPS_FIELD_READER:-.sources/field-update}"
stage_modules() {
  local revision="$1" file target tmp
  shift
  if ! git -C "$repo" cat-file -e "$revision^{commit}" 2>/dev/null; then
    git -C "$repo" fetch --depth 1 --filter=blob:none origin "$revision"
  fi
  for file in "$@"; do
    target="$reader/$file"
    mkdir -p "$(dirname "$target")"
    if [[ -f "$target" ]]; then
      git -C "$repo" show "$revision:$file" | cmp - "$target"
    else
      tmp=$(mktemp "$target.XXXXXX")
      git -C "$repo" show "$revision:$file" > "$tmp"
      mv "$tmp" "$target"
    fi
  done
}
stage_modules 98737b46e63b1fbe61480222046eab83a78585af \
  apps/mobile/src/projects/{book,explorerData}.ts \
  src/maps/project-explorer/adapters/{ieaHubs,researchMap,researchRecordsTypes}.ts \
  src/lib/projectTypes.ts scripts/iea-data-centres/refresh.py
# Source the named markers, ground styling and simulator helpers from one Field revision.
field=125fe8ab9d2ff4c1beb94cf38fb18b33f5cfea97
stage_modules "$field" \
  LICENSE apps/mobile/src/indoor/{CampusLayers,CampusSheet}.tsx \
  apps/mobile/src/indoor/grounds.ts \
  src/pages/dev-indoor-maps/{campus-roads,campus-site}.json \
  src/pages/dev-indoor-maps/{campusLabels,campusMarks,openHours,campusSite,groundLook,groundTones}.ts
# Setup runs before the pinned simulator's submodule checkout. Stage only
# the newer helper sources and license, leaving both git trees unchanged.
hart=$(git -C "$repo" rev-parse "$field:vendor/hart-ski-hill")
node "$(dirname "$0")/stage-ride-school.js" "$reader" "$hart"
if [[ "${1:-}" == --private-snapshot ]]; then
  [[ "${APPPATH_PRIVATE_REFERENCE:-}" == 1 ]] || { echo 'Private review mode required' >&2; exit 1; }
  python3 "$reader/scripts/iea-data-centres/refresh.py" --hubs-only --snapshot-only
fi
