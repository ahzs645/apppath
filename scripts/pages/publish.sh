#!/usr/bin/env bash
# Only upload the static site. Keep generated OpenPeach assets out of the source branch.
set -euo pipefail
repo="$(git rev-parse --show-toplevel)"
cd "$repo"
origin="$(git remote get-url origin)"
case "${origin%.git}" in
  https://github.com/ahzs645/apppath | git@github.com:ahzs645/apppath) ;;
  *) echo "origin is not ahzs645/apppath: $origin" >&2; exit 1 ;;
esac
test -s dist/pages/compare.html
test -s dist/pages/index.html
if [[ -f dist/pages/lab/mobile/uikit/AppPathUIKit.wasm.gz ]]; then
  node scripts/apps/views/check-site.js dist/pages
fi
for app in tcger pgmaps; do
  test -s "dist/pages/$app/manifest.json"
done
ref=refs/heads/gh-pages
parents=()
if [[ -n "$(git ls-remote --heads origin "$ref")" ]]; then
  git fetch origin "$ref"
  parents=(-p "$(git rev-parse FETCH_HEAD)")
fi
index="$(mktemp -d)"
tree="$(
  export GIT_DIR="$(git rev-parse --absolute-git-dir)"
  export GIT_WORK_TREE="$repo/dist/pages"
  export GIT_INDEX_FILE="$index/pages"
  cd "$GIT_WORK_TREE"
  git add -f -- .nojekyll index.html compare.html licenses pgmaps tcger
  if [[ -f legacy.html ]]; then git add -f -- legacy.html; fi
  if [[ -f lab/mobile/uikit/AppPathUIKit.wasm.gz ]]; then git add -f -- AppPath-Views.html; fi
  if [[ -f lab/index.html ]]; then git add -f -- lab; fi
  git write-tree
)"
commit="$(git commit-tree "$tree" "${parents[@]}" -m 'Publish tested TCGer and PGMaps browser renderers')"
git push origin "$commit:$ref"
printf '%s\n' "$commit" > scripts/pages/revision.txt
echo "Publish the updated revision.txt with the corresponding source changes on main."
