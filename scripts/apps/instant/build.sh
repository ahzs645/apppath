#!/usr/bin/env bash
# SwiftPeek's engine as one WebAssembly file. Needs Rust with the wasm32-wasip1
# target, and the Swift toolchain's clang with its WebAssembly SDK for the parser.
set -euo pipefail
root="$PWD"
ref=b3a1a25cb3a85c612447811d5911afc0b3e45dc2
dir="$root/.runtimes/swiftpeek"
out="$root/dist/pages/lab/instant"
[[ -d "$dir/.git" ]] || git init -q "$dir"
git -C "$dir" cat-file -e "$ref^{commit}" 2>/dev/null ||
  git -C "$dir" fetch -q --depth=1 https://github.com/Michalogene/swiftpeek.git "$ref"
git -C "$dir" checkout -q --force --detach "$ref"
# A patch can add files, which a second build would trip over.
git -C "$dir" clean -qfd
# In the order of their names: the ones with a z change what the others made.
git -C "$dir" apply --whitespace=nowarn "$root"/scripts/apps/instant/patches/*.patch
# The patch adds names of symbols and their free icons: pack them into the table again.
(cd "$dir" && cargo run -q -p xtask -- symbols)
swift="${SWIFT_BIN:-$(dirname "$(command -v swiftc)")}"
sdk="$(ls -d "$HOME"/.swiftpm/swift-sdks/swift-*_wasm.artifactbundle/*/wasm32-unknown-wasip1/WASI.sdk | tail -1)"
ar="$swift/llvm-ar"
# Xcode has no llvm-ar. Rust's own is in: rustup component add llvm-tools
[[ -x "$ar" ]] || ar="$(cd scripts/apps/instant/engine && ls "$(rustc --print sysroot)"/lib/rustlib/*/bin/llvm-ar)"
export CC_wasm32_wasip1="$swift/clang" AR_wasm32_wasip1="$ar"
export CFLAGS_wasm32_wasip1="--target=wasm32-wasip1 --sysroot=$sdk -Oz"
# The engine asks for a 16 MB stack. Deep views need it.
export RUSTFLAGS="-C link-arg=-zstack-size=16777216"
# rust-toolchain.toml beside the crate picks the compiler.
(cd scripts/apps/instant/engine &&
  cargo build --locked --release --target wasm32-wasip1 --target-dir "$dir/target/apppath")
mkdir -p "$out"
gzip -9nc "$dir/target/apppath/wasm32-wasip1/release/apppath_instant.wasm" > "$out/engine.wasm.gz"
cp "$dir"/LICENSE-{MIT,APACHE} "$dir/THIRD_PARTY_NOTICES.md" "$out/"
# The engine holds these fonts and icons, whose licences must travel with it.
mkdir -p "$out/licenses"
cp "$dir/assets/fonts/inter/LICENSE.txt" "$out/licenses/Inter-OFL.txt"
cp "$dir/assets/fonts/noto/LICENSE.txt" "$out/licenses/Noto-OFL.txt"
cp "$dir/assets/symbols/phosphor/LICENSE" "$out/licenses/Phosphor-LICENSE.txt"
cp "$dir/assets/symbols/lucide/LICENSE" "$out/licenses/Lucide-LICENSE.txt"
# Some colours of Increase Contrast are from Flutter.
cp scripts/apps/licenses/flutter.txt "$out/licenses/Flutter-LICENSE.txt"
# Fonts that the page loads when a text needs them.
python3 -I "$root/scripts/apps/instant/fonts.py" "$root/.runtimes/fonts" "$out"
