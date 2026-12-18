#!/bin/bash
# Shared by ad-hoc packaging and the isolated Developer ID job.
mac_image_name() {
  local version
  version=$(node -p "require('./src-tauri/tauri.conf.json').version") || return 1
  [[ "$version" =~ ^[0-9][0-9a-zA-Z.+-]*$ ]] || return 1
  printf 'ode-desktop-darwin-universal-%s.dmg\n' "$version"
}

create_mac_image() (
  set -euo pipefail
  local app=$1 image=$2 stage
  stage=$(mktemp -d)
  trap 'rm -rf "$stage"' EXIT
  ditto "$app" "$stage/ODE Desktop.app"
  ln -s /Applications "$stage/Applications"
  mkdir -p "$(dirname "$image")"
  hdiutil create -ov -format UDZO -fs HFS+ -volname "ODE Desktop" \
    -srcfolder "$stage" "$image"
)

# Always hash the final bytes. Stapling changes the disk image.
checksum_mac_image() (
  set -euo pipefail
  local name
  name=$(basename "$1")
  cd "$(dirname "$1")"
  shasum -a 256 "$name" > "$name.sha256"
  shasum -a 256 -c "$name.sha256"
)
