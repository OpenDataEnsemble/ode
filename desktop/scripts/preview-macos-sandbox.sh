#!/bin/bash
# Build an isolated preview from the finished universal app. Never stage it in dist-ci.
set -euo pipefail

source_app="src-tauri/target/universal-apple-darwin/release/bundle/macos/ODE Desktop.app"
entitlements="src-tauri/Entitlements.sandbox.plist"
plutil -lint "$entitlements"
stage=$(mktemp -d "${TMPDIR:-/tmp}/ode-sandbox.XXXXXXXX")
app="$stage/ODE Desktop.app"
ditto "$source_app" "$app"

# The standalone CLI is for direct distribution. Keep the preview's container
# and preferences separate from the installed app and future production builds.
rm "$app/Contents/MacOS/ode"
plutil -replace CFBundleIdentifier -string org.opendataensemble.custodian.sandbox "$app/Contents/Info.plist"
codesign --force --sign "${ODE_PREVIEW_IDENTITY:--}" --entitlements "$entitlements" "$app"
codesign --verify --strict --deep "$app"
executable=$(plutil -extract CFBundleExecutable raw -o - "$app/Contents/Info.plist")
lipo "$app/Contents/MacOS/$executable" -verify_arch x86_64 arm64
codesign -d --entitlements :- "$app" > "$stage/signed.plist"
for key in app-sandbox network.client files.user-selected.read-write files.bookmarks.app-scope; do
  test "$(/usr/libexec/PlistBuddy -c "Print :com.apple.security.$key" "$stage/signed.plist")" = true
done

# The original app must still contain the CLI and pass its own signature check.
test -x "$source_app/Contents/MacOS/ode"
codesign --verify --strict --deep "$source_app"
printf 'Sandbox preview for local testing only: %s\n' "$app"
