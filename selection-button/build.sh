#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
dest="${1:-$PWD/build}"
product="$dest/Orca 选中提问.app"
if [[ -e "$product" || -L "$product" ]]; then echo "Choose a new build location. The target already exists." >&2; exit 1; fi
mkdir -p "$dest"
# Keep cloud sync metadata out of the bundle while codesign seals the resources.
stage=$(mktemp -d "${TMPDIR:-/tmp}/orca-selection.XXXXXX")
trap 'rm -rf "$stage"' EXIT
target="$stage/Orca 选中提问.app"
mkdir -p "$target/Contents/MacOS" "$target/Contents/Resources"
cp -X Info.plist "$target/Contents/Info.plist"
cp -X Duo.icns "$target/Contents/Resources/"
cp -RX en.lproj zh-Hans.lproj "$target/Contents/Resources/"
/usr/bin/swiftc -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -O -whole-module-optimization Sources/*.swift -o "$target/Contents/MacOS/OrcaSelection"
/usr/bin/codesign --force --options runtime --sign - "$target"
/usr/bin/codesign --verify --strict --deep "$target"
/usr/bin/ditto --noextattr --norsrc "$target" "$product"
/usr/bin/codesign --verify --strict --deep "$product"
echo "OK  $product"
