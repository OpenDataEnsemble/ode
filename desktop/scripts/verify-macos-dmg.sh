#!/bin/bash
# Verify what the user will copy from the disk image, including nested code.
set -euo pipefail

image=${1:?Pass the path to the universal ODE Desktop DMG}
mode=${2:-verify}
case "$mode" in
  verify) ;;
  --extract) destination=${3:?Missing destination directory} ;;
  --notarized) team=${3:?Missing Apple Team ID} ;;
  *) echo "Unknown verification mode: $mode" >&2; exit 1 ;;
esac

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
[[ "$executable" == "odedesktop" ]] || { echo "Unexpected main executable" >&2; exit 1; }
for name in "$executable" ode; do
  binary="$app/Contents/MacOS/$name"
  [[ -f "$binary" && ! -L "$binary" && -x "$binary" ]] || { echo "Missing executable: $name" >&2; exit 1; }
  lipo -info "$binary"
  lipo "$binary" -verify_arch x86_64 arm64
done
codesign --verify --deep --strict --all-architectures --verbose=2 "$app"

case "$mode" in
  --extract)
    # Copy only the verified application, never the disk image's other contents.
    [[ -d "$destination" && ! -e "$destination/ODE Desktop.app" ]]
    ditto "$app" "$destination/ODE Desktop.app"
    ;;
  --notarized)
    codesign --verify --strict "$image"
    for target in "$image" "$app" "$app/Contents/MacOS/ode"; do
      details=$(codesign --display --verbose=4 "$target" 2>&1)
      grep -Fxq "TeamIdentifier=$team" <<< "$details"
      grep -q '^Authority=Developer ID Application:' <<< "$details"
      grep -q '^Timestamp=' <<< "$details"
      if [[ "$target" != "$image" ]]; then
        grep -q 'flags=.*runtime' <<< "$details"
      fi
    done
    xcrun stapler validate "$image"
    spctl --assess --type open --context context:primary-signature --verbose=4 "$image"
    spctl --assess --type execute --verbose=4 "$app"
    ;;
esac
