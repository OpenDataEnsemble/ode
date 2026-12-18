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
source scripts/macos-dmg.sh
image="dist-ci/$(mac_image_name)"
create_mac_image "$app" "$image"
bash scripts/verify-macos-dmg.sh "$image"
checksum_mac_image "$image"
