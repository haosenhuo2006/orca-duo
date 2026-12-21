#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
dest="$1"
target="$dest/Orca 选中提问.app"
if [[ -e "$target" ]]; then echo "Target already exists; choose a new build location." >&2; exit 1; fi
mkdir -p "$target/Contents/MacOS" "$target/Contents/Resources"
cp -X Info.plist "$target/Contents/Info.plist"
cp -X Duo.icns "$target/Contents/Resources/"
/usr/bin/swiftc -swift-version 5 -target "$(uname -m)-apple-macosx13.0" -O -whole-module-optimization Sources/*.swift -o "$target/Contents/MacOS/OrcaSelection"
/usr/bin/codesign --force --options runtime --sign - "$target"
/usr/bin/codesign --verify --strict --deep "$target"
echo "OK  $target"
