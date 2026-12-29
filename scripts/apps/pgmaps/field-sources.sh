#!/usr/bin/env bash
# Keep the pinned mobile app and add the matching map-explorer reader.
# Never download project data as a side effect of a public site build.
set -euo pipefail
repo="${MOBILE_SOURCES:-.sources/mobile}/pgmaps"
reader="${PGMAPS_FIELD_READER:-.sources/field-update}"
revision=98737b46e63b1fbe61480222046eab83a78585af
if ! git -C "$repo" cat-file -e "$revision^{commit}" 2>/dev/null; then
  git -C "$repo" fetch --depth 1 --filter=blob:none origin "$revision"
fi
for file in apps/mobile/src/projects/{book,explorerData}.ts \
  src/maps/project-explorer/adapters/{ieaHubs,researchMap,researchRecordsTypes}.ts \
  src/lib/projectTypes.ts scripts/iea-data-centres/refresh.py; do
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
if [[ "${1:-}" == --private-snapshot ]]; then
  [[ "${APPPATH_PRIVATE_REFERENCE:-}" == 1 ]] || { echo 'Private review mode required' >&2; exit 1; }
  python3 "$reader/scripts/iea-data-centres/refresh.py" --hubs-only --snapshot-only
fi
