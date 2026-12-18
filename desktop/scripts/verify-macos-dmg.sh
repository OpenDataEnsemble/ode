#!/bin/bash
# Verify what the user will copy from the disk image, including nested code.
set -euo pipefail

image=${1:?Pass the path to the universal ODE Desktop DMG}
hdiutil verify "$image"
mount=$(mktemp -d)
cleanup() {
  if [[ "$mounted" == yes ]]; then
    hdiutil detach "$mount"
  fi
  if [[ -d "$mount" ]]; then rmdir "$mount"; fi
}
mounted=no
trap cleanup EXIT
hdiutil attach -nobrowse -readonly -mountpoint "$mount" "$image"
mounted=yes

app="$mount/ODE Desktop.app"
plist="$app/Contents/Info.plist"
config="$(cd "$(dirname "$0")/../src-tauri" && pwd)/tauri.conf.json"
[[ -d "$app" && ! -L "$app" && -f "$plist" ]] || { echo "Missing ODE Desktop.app" >&2; exit 1; }
[[ "$(readlink "$mount/Applications")" == /Applications ]] || { echo "Missing Applications shortcut" >&2; exit 1; }
for pair in CFBundleIdentifier:identifier CFBundleShortVersionString:version; do
  expected=$(node -p 'require(process.argv[1])[process.argv[2]]' "$config" "${pair#*:}")
  actual=$(plutil -extract "${pair%:*}" raw -o - "$plist")
  if [[ "$actual" != "$expected" ]]; then
    echo "Unexpected ${pair%:*}: $actual (expected $expected)" >&2
    exit 1
  fi
done

executable=$(plutil -extract CFBundleExecutable raw -o - "$plist")
for name in "$executable" ode; do
  binary="$app/Contents/MacOS/$name"
  [[ -x "$binary" ]] || { echo "Missing executable: $name" >&2; exit 1; }
  lipo -info "$binary"
  lipo "$binary" -verify_arch x86_64 arm64
done
codesign --verify --deep --strict --all-architectures --verbose=2 "$app"
