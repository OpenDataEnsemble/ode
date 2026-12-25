#!/bin/bash
# Runs only in the isolated, approved App Store Connect job.
set +x
set -euo pipefail
umask 077
[[ "$GITHUB_REPOSITORY" == OpenDataEnsemble/ode && "$GITHUB_RUN_ATTEMPT" == 1 ]] || exit 1
# apple_version.py verifies the published release payload, tag and branch ancestry
# in this checkout before the workflow passes any credentials to this step.
if [[ "$GITHUB_EVENT_NAME" == release ]]; then
  [[ "$GITHUB_REF" == refs/tags/* && "$ACTION_MODE" == upload ]] || exit 1
else
  [[ "$GITHUB_EVENT_NAME" == workflow_dispatch ]] || exit 1
fi
if [[ "$GITHUB_REF" == refs/heads/dev ]]; then
  [[ "$GITHUB_REF_PROTECTED" == true ]] || exit 1
elif [[ "$GITHUB_REF" =~ ^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+-(alpha|beta|rc)\.[1-9][0-9]*$ ]]; then
  [[ "$GITHUB_EVENT_NAME" == release && "$GITHUB_REF_PROTECTED" == true &&
     "${ODE_TESTFLIGHT_CANDIDATE:-}" == "${GITHUB_REF#refs/tags/}@$GITHUB_SHA" ]] || exit 1
else
  # apple_version.py has already checked that the tag matches Desktop.
  [[ "$GITHUB_REF" =~ ^refs/tags/v[0-9]+\.[0-9]+\.[0-9]+$ && "$ACTION_MODE" != diagnose ]] || exit 1
fi
[[ "$ACTION_MODE" == diagnose || "$ACTION_MODE" == validate || "$ACTION_MODE" == upload ]] || exit 1
: "${STORE_APP_P12:?Missing Apple Distribution PKCS#12}"
: "${STORE_APP_PASSWORD:?Missing app certificate password}"
: "${STORE_INSTALLER_P12:?Missing Mac Installer Distribution PKCS#12}"
: "${STORE_INSTALLER_PASSWORD:?Missing installer certificate password}"
: "${STORE_PROFILE:?Missing Mac App Store Connect profile}"
# A missing GitHub vars.* or secrets.* entry expands to an empty string.
if [[ -n "${STORE_TEAM_ID:-}" && -n "${STORE_TEAM_ID_SECRET:-}" &&
      "$STORE_TEAM_ID" != "$STORE_TEAM_ID_SECRET" ]]; then
  echo "STORE_TEAM_ID differs between GitHub variables and secrets." >&2
  exit 1
fi
STORE_TEAM_ID=${STORE_TEAM_ID:-${STORE_TEAM_ID_SECRET:-}}
unset STORE_TEAM_ID_SECRET
: "${STORE_TEAM_ID:?Set STORE_TEAM_ID as a desktop-testflight variable or secret}"
[[ "$STORE_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]] || { echo "Invalid STORE_TEAM_ID format" >&2; exit 1; }
if [[ "$ACTION_MODE" != diagnose ]]; then
  : "${STORE_API_KEY:?Missing team API private key}"
  [[ "$STORE_KEY_ID" =~ ^[A-Z0-9]{10}$ ]] || exit 1
  [[ "$STORE_ISSUER_ID" =~ ^[0-9a-fA-F-]{36}$ ]] || exit 1
fi
export -n STORE_TEAM_ID STORE_APP_P12 STORE_APP_PASSWORD STORE_INSTALLER_P12 STORE_INSTALLER_PASSWORD STORE_PROFILE STORE_API_KEY

app="ODE Desktop.app"
pkg="ODE-Desktop.pkg"
work=$(mktemp -d)
chain="$work/store.keychain-db"
# Save the search list before create-keychain, which can change it.
restore_list=0
release_keychain() {
  if [[ "$restore_list" == 1 ]]; then
    python3 - "$work/search-list" <<'PY'
from pathlib import Path
import shlex, subprocess, sys
paths = shlex.split(Path(sys.argv[1]).read_text())
subprocess.run(["security", "list-keychains", "-d", "user", "-s", *paths], check=True)
PY
    restore_list=0
  fi
  if [[ -f "$chain" ]]; then security delete-keychain "$chain"; fi
}
cleanup() {
  set +e
  release_keychain
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

if [[ "$ACTION_MODE" == diagnose ]]; then
  # Exercise both private keys without launching code or distributing the probe.
  app="$work/SigningProbe.app"
  pkg="$work/SigningProbe.pkg"
  (
    umask 022
    mkdir -p "$app/Contents/MacOS"
    printf 'int main(void) { return 0; }\n' | xcrun clang -x c - -o "$app/Contents/MacOS/SigningProbe"
    python3 - "$app/Contents/Info.plist" <<'PY'
from pathlib import Path
import plistlib, sys
sys.path.insert(0, "scripts")
from apple_version import BUNDLE
Path(sys.argv[1]).write_bytes(plistlib.dumps(dict(
    CFBundleIdentifier=BUNDLE, CFBundleExecutable="SigningProbe",
    CFBundleName="SigningProbe", CFBundlePackageType="APPL",
    CFBundleVersion="1", CFBundleShortVersionString="1.0",
)))
PY
  )
fi

security list-keychains -d user > "$work/search-list"
restore_list=1
# This job runs on a fresh runner. Never execute the app or installer.
password=$(openssl rand -hex 32)
security create-keychain -p "$password" "$chain"
security set-keychain-settings -lut 1800 "$chain"
security unlock-keychain -p "$password" "$chain"
# codesign also uses the search list when constructing its certificate chain.
security list-keychains -d user -s "$chain"
printf %s "$STORE_APP_P12" | base64 -D > "$work/app.p12"
printf %s "$STORE_INSTALLER_P12" | base64 -D > "$work/installer.p12"
security import "$work/app.p12" -k "$chain" -P "$STORE_APP_PASSWORD" -T /usr/bin/codesign
security import "$work/installer.p12" -k "$chain" -P "$STORE_INSTALLER_PASSWORD" -T /usr/bin/productbuild -T /usr/bin/productsign
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$password" "$chain" >/dev/null
unset password STORE_APP_P12 STORE_APP_PASSWORD STORE_INSTALLER_P12 STORE_INSTALLER_PASSWORD

printf %s "$STORE_PROFILE" | base64 -D > "$work/embedded.provisionprofile"
unset STORE_PROFILE
security cms -D -i "$work/embedded.provisionprofile" -o "$work/profile.plist"
identities=$(python3 scripts/apple_signing.py select "$chain" "$STORE_TEAM_ID" "$work/profile.plist")
read -r app_id installer_sha256 installer_name <<< "$identities"
[[ "$app_id" =~ ^[0-9A-F]{40}$ && "$installer_sha256" =~ ^[0-9a-f]{64}$ && -n "$installer_name" ]] || exit 1

python3 scripts/apple_bundle.py profile "$work/profile.plist" "$STORE_TEAM_ID" "$app_id" "$work/entitlements.plist"
# Only the distributable files should be readable by other users. Keep the
# original profile, signing keys and later API credentials under umask 077.
(
  umask 022
  install -m 0644 "$work/embedded.provisionprofile" "$app/Contents/embedded.provisionprofile"
  echo "Signing application with codesign"
  codesign --force --sign "$app_id" --options runtime \
    --entitlements "$work/entitlements.plist" --timestamp "$app"
  echo "Verifying application signature, entitlements and permissions"
  codesign --verify --deep --strict --all-architectures "$app"
  python3 scripts/apple_signing.py verify-entitlements "$app" "$work/entitlements.plist"
  if [[ "$ACTION_MODE" != diagnose ]]; then python3 scripts/apple_bundle.py check; fi
  python3 scripts/apple_bundle.py check-permissions "$app"
  echo "Signing installer with productbuild"
  productbuild --component "$app" /Applications --sign "$installer_name" --keychain "$chain" "$pkg"
)
echo "Verifying installer certificate fingerprint"
LC_ALL=C pkgutil --check-signature "$pkg" |
  python3 scripts/apple_signing.py verify-package "$installer_sha256"
release_keychain
if [[ "$ACTION_MODE" == diagnose ]]; then
  echo "Local app and installer signing checks passed. No upload attempted." >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

# altool looks in ./private_keys for team API credentials.
mkdir "$work/private_keys"
printf %s "$STORE_API_KEY" | base64 -D > "$work/private_keys/AuthKey_${STORE_KEY_ID}.p8"
unset STORE_API_KEY
args=(--type macos --file "$PWD/$pkg" --apiKey "$STORE_KEY_ID" --apiIssuer "$STORE_ISSUER_ID")
shasum -a 256 "$pkg" | tee package.sha256 >> "$GITHUB_STEP_SUMMARY"
(
  cd "$work"
  echo "Validating Desktop with App Store Connect"
  xcrun altool --validate-app "${args[@]}"
  if [[ "$ACTION_MODE" == upload ]]; then
    echo "Uploading Desktop to App Store Connect"
    xcrun altool --upload-app "${args[@]}"
  fi
)
echo "App Store Connect command completed: $ACTION_MODE" >> "$GITHUB_STEP_SUMMARY"
