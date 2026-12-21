#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
dest="${1:-$PWD/build}"
mkdir -p "$dest"
stage=$(mktemp -d "${TMPDIR:-/tmp}/duo-build.XXXXXX")
trap 'rm -rf "$stage"' EXIT
out="$stage/Orca Duo.app"
mac="$out/Contents/MacOS"
res="$out/Contents/Resources"
mkdir -p "$mac" "$res"
cp -X Info.plist "$out/Contents/"
cp -RX ui gemini-collab/scripts login.command Duo.icns "$res/"
minimum=$(plutil -extract LSMinimumSystemVersion raw Info.plist)
swiftc -target "$(uname -m)-apple-macosx${minimum}" -O main.swift -o "$mac/OrcaDuo"
actual=$(xcrun vtool -show-build "$mac/OrcaDuo" | awk '$1 == "minos" {print $2}')
if [[ "$actual" != "$minimum" ]]; then
  echo "Expected macOS $minimum, binary declares $actual" >&2
  exit 1
fi
codesign --force --sign - "$out"
codesign --verify --deep --strict "$out"
ditto --noextattr --norsrc "$out" "$dest/Orca Duo.app"
codesign --verify --deep --strict "$dest/Orca Duo.app"

# Optional, on-demand macOS selection service. No login item or global shortcut.
helper="$stage/Orca Gemini Quote.service"
mkdir -p "$helper/Contents/MacOS"
cp -X quote-service/Info.plist "$helper/Contents/"
swiftc -target "$(uname -m)-apple-macosx${minimum}" -O quote-service/*.swift -o "$helper/Contents/MacOS/OrcaGeminiQuote"
codesign --force --sign - "$helper"
codesign --verify --deep --strict "$helper"
ditto --noextattr --norsrc "$helper" "$dest/Orca Gemini Quote.service"
codesign --verify --deep --strict "$dest/Orca Gemini Quote.service"
