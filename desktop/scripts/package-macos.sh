#!/bin/bash
# Run from desktop/ after building the universal .app. No Finder session is needed.
set -euo pipefail

app="src-tauri/target/universal-apple-darwin/release/bundle/macos/ODE Desktop.app"
version=$(node -p "require('./src-tauri/tauri.conf.json').version")
image="dist-ci/ode-desktop-darwin-universal-$version.dmg"

# Stage only the finished application and the drag-to-install shortcut.
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
ditto "$app" "$stage/ODE Desktop.app"
ln -s /Applications "$stage/Applications"
mkdir -p dist-ci
hdiutil create -ov -format UDZO -fs HFS+ -volname "ODE Desktop" \
  -srcfolder "$stage" "$image"
bash scripts/verify-macos-dmg.sh "$image"

# Store the basename so the check also works in a user's Downloads folder.
cd dist-ci
name=$(basename "$image")
shasum -a 256 "$name" > "$name.sha256"
shasum -a 256 -c "$name.sha256"
