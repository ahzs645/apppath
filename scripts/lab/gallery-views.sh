#!/usr/bin/env bash
set -euo pipefail
cp "$1/scripts/lab/Gallery.swift" "$3/ContentView.swift"
cp "$2/Components/DemoComponents.swift" "$3/"
for name in Variants Containers Contrast DynamicAdaptation TextAndIcons TintedInteractive; do
  cp "$2/Examples/${name}Example.swift" "$3/"
done
