#!/usr/bin/env bash
# Parse both iOS targets without requesting Apple frameworks or a signing identity.
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/.sources"
check_syntax() {
  local label="$1"
  shift
  swiftc -frontend -parse -enable-bare-slash-regex -target arm64-apple-ios26.0 "$@"
  printf '%s syntax OK\n' "$label"
}
tcger=()
while IFS= read -r -d '' file; do tcger+=("$file"); done < <(find "$root/tcger/mobile-apps/ios/TCGer/TCGer" -name '*.swift' -print0)
pgmaps=("$root"/pgmaps/apps/mobile/modules/*/ios/*.swift)
check_syntax "TCGer iOS (${#tcger[@]} files)" "${tcger[@]}"
check_syntax "PGMaps Field (${#pgmaps[@]} files)" -D PGMAPS_NATIVE_TERRAIN "${pgmaps[@]}"
