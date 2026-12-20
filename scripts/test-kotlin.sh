#!/usr/bin/env bash
# Run just the Android client's portable Kotlin tests. No Android UI or model downloads.
set -euo pipefail
cd "$(dirname "$0")/.."
src="$PWD/.sources/tcger/mobile-apps/android/app/src"
dir=java/com/ahmadjalil/tcger/data/scanner
gradle_home="${GRADLE_USER_HOME:-$HOME/.gradle}"
libs=("$gradle_home"/wrapper/dists/gradle-8.9-bin/*/gradle-8.9/lib)
classpath="${JUNIT4_CLASSPATH:-${libs[0]}/junit-4.13.2.jar:${libs[0]}/hamcrest-core-1.3.jar}"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
files=()
classes=()
for test in AutomaticCaptureRearmGate CardTitleExtractor ScannerPreviewAnalysisThrottle; do
  files+=("$src/main/$dir/$test.kt" "$src/test/$dir/${test}Test.kt")
  classes+=("com.ahmadjalil.tcger.data.scanner.${test}Test")
done
kotlinc -cp "$classpath" "${files[@]}" -d "$tmp/tests.jar"
kotlin -cp "$tmp/tests.jar:$classpath" org.junit.runner.JUnitCore "${classes[@]}"
