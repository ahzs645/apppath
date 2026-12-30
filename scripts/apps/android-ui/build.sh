#!/usr/bin/env bash
# TCGer's Android screens as WebAssembly. Needs JDK 21 and Gradle 8.14 or later,
# but not the Android SDK. Takes about four minutes and 4 GB of memory.
set -euo pipefail
root="$PWD"
here="$root/scripts/apps/android-ui"
revision="$(cat "$here/revision.txt")"
source="${TCGER_ANDROID:-$root/.sources/tcger-android}"
if [[ ! -e "$source/.git" ]]; then
  git clone --no-checkout --depth=1 --filter=blob:none https://github.com/ahzs645/TCGer.git "$source"
  git -C "$source" sparse-checkout set mobile-apps/android
fi
if [[ "$(git -C "$source" rev-parse HEAD)" != "$revision" || ! -d "$source/mobile-apps" ]]; then
  [[ -z "${TCGER_ANDROID:-}" ]] || { echo "Check out $revision in $source" >&2; exit 1; }
  git -C "$source" fetch --depth=1 origin "$revision"
  git -C "$source" checkout -q --detach "$revision"
fi
(cd "$here" && "${GRADLE:-gradle}" --max-workers=2 --no-daemon -q page -Ptcger="$source")
node "$here/pack.js"
