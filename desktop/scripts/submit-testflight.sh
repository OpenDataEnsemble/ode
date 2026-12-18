#!/bin/bash
# Runs only in the isolated, approved App Store Connect job.
set +x
set -euo pipefail
umask 077
[[ "$GITHUB_EVENT_NAME" == workflow_dispatch && "$GITHUB_RUN_ATTEMPT" == 1 ]]
[[ "$GITHUB_REF" == refs/heads/dev || "$GITHUB_REF" =~ ^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ "$ACTION_MODE" == validate || "$ACTION_MODE" == upload ]]
: "${STORE_APP_P12:?Missing Apple Distribution PKCS#12}"
: "${STORE_APP_PASSWORD:?Missing app certificate password}"
: "${STORE_INSTALLER_P12:?Missing Mac Installer Distribution PKCS#12}"
: "${STORE_INSTALLER_PASSWORD:?Missing installer certificate password}"
: "${STORE_PROFILE:?Missing Mac App Store Connect profile}"
: "${STORE_API_KEY:?Missing team API private key}"
[[ "$STORE_KEY_ID" =~ ^[A-Z0-9]{10}$ && "$STORE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]]
[[ "$STORE_ISSUER_ID" =~ ^[0-9a-fA-F-]{36}$ ]]
export -n STORE_APP_P12 STORE_APP_PASSWORD STORE_INSTALLER_P12 STORE_INSTALLER_PASSWORD STORE_PROFILE STORE_API_KEY

app="ODE Desktop.app"
pkg="ODE-Desktop.pkg"
work=$(mktemp -d)
chain="$work/store.keychain-db"
cleanup() {
  if [[ -f "$chain" ]]; then security delete-keychain "$chain" || true; fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

# This job runs on a fresh runner. Never execute the app or installer.
password=$(openssl rand -hex 32)
security create-keychain -p "$password" "$chain"
security set-keychain-settings -lut 1800 "$chain"
security unlock-keychain -p "$password" "$chain"
printf %s "$STORE_APP_P12" | base64 -D > "$work/app.p12"
printf %s "$STORE_INSTALLER_P12" | base64 -D > "$work/installer.p12"
security import "$work/app.p12" -k "$chain" -P "$STORE_APP_PASSWORD" -T /usr/bin/codesign
security import "$work/installer.p12" -k "$chain" -P "$STORE_INSTALLER_PASSWORD" -T /usr/bin/productbuild -T /usr/bin/productsign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$chain" >/dev/null
unset password STORE_APP_P12 STORE_APP_PASSWORD STORE_INSTALLER_P12 STORE_INSTALLER_PASSWORD

app_id=$(security find-identity -v -p codesigning "$chain" |
  awk -v team="($STORE_TEAM_ID)" '/"(Apple Distribution|3rd Party Mac Developer Application): / && index($0, team) {print $2}')
installer_id=$(security find-identity -v -p basic "$chain" |
  awk -v team="($STORE_TEAM_ID)" '/"(3rd Party Mac Developer Installer|Mac Installer Distribution): / && index($0, team) {print $2}')
[[ "$app_id" =~ ^[0-9A-Fa-f]{40}$ && "$installer_id" =~ ^[0-9A-Fa-f]{40}$ ]] || {
  echo 'Expected one App Store app identity and one installer identity for this team' >&2
  exit 1
}

profile="$app/Contents/embedded.provisionprofile"
printf %s "$STORE_PROFILE" | base64 -D > "$profile"
security cms -D -i "$profile" -o "$work/profile.plist"
python3 scripts/apple_bundle.py profile "$work/profile.plist" "$STORE_TEAM_ID" "$app_id" "$work/entitlements.plist"
codesign --force --sign "$app_id" --keychain "$chain" --options runtime \
  --entitlements "$work/entitlements.plist" --timestamp "$app"
codesign --verify --deep --strict --all-architectures "$app"
codesign -d --entitlements :- "$app" > "$work/signed.plist"
python3 - "$work/entitlements.plist" "$work/signed.plist" <<'PY'
import plistlib, sys
with open(sys.argv[1], "rb") as expected, open(sys.argv[2], "rb") as actual:
    if plistlib.load(expected) != plistlib.load(actual):
        raise SystemExit("Signed entitlements differ from approved set")
PY
python3 scripts/apple_bundle.py check
productbuild --component "$app" /Applications --sign "$installer_id" --keychain "$chain" "$pkg"
pkgutil --check-signature "$pkg" > "$work/signature.txt"
grep -F "($STORE_TEAM_ID)" "$work/signature.txt" >/dev/null
security delete-keychain "$chain"

# altool looks in ./private_keys for team API credentials.
mkdir "$work/private_keys"
printf %s "$STORE_API_KEY" | base64 -D > "$work/private_keys/AuthKey_${STORE_KEY_ID}.p8"
unset STORE_API_KEY
args=(--type macos --file "$PWD/$pkg" --apiKey "$STORE_KEY_ID" --apiIssuer "$STORE_ISSUER_ID")
shasum -a 256 "$pkg" | tee package.sha256 >> "$GITHUB_STEP_SUMMARY"
(
  cd "$work"
  xcrun altool --validate-app "${args[@]}"
  if [[ "$ACTION_MODE" == upload ]]; then
    xcrun altool --upload-app "${args[@]}"
  fi
)
echo "App Store Connect command completed: $ACTION_MODE" >> "$GITHUB_STEP_SUMMARY"
