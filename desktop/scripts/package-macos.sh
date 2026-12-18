#!/bin/bash
# Run from desktop/ after a universal Tauri build with --no-bundle. No Finder session is needed.
set -euo pipefail

# Tauri builds both Cargo binaries for each target but only merges the main one.
target=src-tauri/target
release="$target/universal-apple-darwin/release"
lipo -create -output "$release/ode" \
  "$target/aarch64-apple-darwin/release/ode" \
  "$target/x86_64-apple-darwin/release/ode"
codesign --force --sign - "$release/ode"
pnpm exec tauri bundle --verbose --target universal-apple-darwin --bundles app

app="$release/bundle/macos/ODE Desktop.app"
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
