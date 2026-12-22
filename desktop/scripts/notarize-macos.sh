#!/bin/bash
# Run from desktop/ on a fresh macOS runner. Never execute the downloaded app.
set +x
set -euo pipefail
source scripts/macos-dmg.sh

: "${ODE_MAC_CERTIFICATE_BASE64:?Missing Developer ID Application PKCS#12}"
: "${ODE_MAC_CERTIFICATE_PASSWORD:?Missing PKCS#12 password}"
: "${ODE_MAC_TEAM_ID:?Missing Apple Team ID}"
: "${ODE_MAC_KEY_BASE64:?Missing App Store Connect API key}"
: "${ODE_MAC_KEY_ID:?Missing API key ID}"
case "${ODE_MAC_KEY_TYPE:-team}" in
  team) : "${ODE_MAC_ISSUER_ID:?Missing team API issuer ID}" ;;
  individual)
    [[ -z "${ODE_MAC_ISSUER_ID:-}" ]] || { echo 'Omit the issuer ID for individual keys' >&2; exit 1; }
    select_individual_notary_toolchain
    ;;
  *) echo 'Expected team or individual for ODE_MAC_KEY_TYPE' >&2; exit 1 ;;
esac
[[ "$ODE_MAC_TEAM_ID" =~ ^[A-Z0-9]{10}$ ]] || { echo 'Invalid Team ID' >&2; exit 1; }

# Keep credentials out of the environment inherited by subprocesses.
export -n ODE_MAC_CERTIFICATE_BASE64 ODE_MAC_CERTIFICATE_PASSWORD ODE_MAC_KEY_BASE64
name=$(mac_image_name)
input="dist-input/$name"
[[ -f "$input" && ! -L "$input" && ! -e dist-notarized ]] || {
  echo "Expected a fresh signing directory and $input" >&2
  exit 1
}
expected=$(shasum -a 256 < "$input" | awk '{print $1}')
[[ "$(cat "$input.sha256")" == "$expected  $name" ]] || {
  echo 'Mac input checksum mismatch' >&2
  exit 1
}

work=$(mktemp -d)
keychain="$work/signing.keychain-db"
created=no
cleanup() {
  if [[ "$created" == yes ]]; then
    security delete-keychain "$keychain" || echo 'Could not delete temporary keychain' >&2
  fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
bash scripts/verify-macos-dmg.sh "$input" --extract "$work"
app="$work/ODE Desktop.app"

# Import exactly one matching identity into a disposable keychain. Leave
# the login keychain, default keychain and search list settings alone.
keychain_password=$(openssl rand -hex 32)
security create-keychain -p "$keychain_password" "$keychain"
created=yes
security set-keychain-settings -lut 1800 "$keychain"
security unlock-keychain -p "$keychain_password" "$keychain"
printf '%s' "$ODE_MAC_CERTIFICATE_BASE64" | base64 -D > "$work/distribution.p12"
security import "$work/distribution.p12" -k "$keychain" -P "$ODE_MAC_CERTIFICATE_PASSWORD" -T /usr/bin/codesign
rm "$work/distribution.p12"
unset ODE_MAC_CERTIFICATE_BASE64 ODE_MAC_CERTIFICATE_PASSWORD
security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "$keychain_password" "$keychain" >/dev/null
unset keychain_password
identity=$(security find-identity -v -p codesigning "$keychain" |
  awk -v team="($ODE_MAC_TEAM_ID)" '/"Developer ID Application: / && index($0, team) { print $2 }')
[[ "$identity" =~ ^[0-9a-fA-F]{40}$ ]] || {
  echo 'Expected exactly one valid Developer ID Application identity for this team' >&2
  exit 1
}

# Sign nested code first. The Store sandbox entitlements do not apply here.
sign=(codesign --force --sign "$identity" --keychain "$keychain" --timestamp)
"${sign[@]}" --options runtime "$app/Contents/MacOS/ode"
"${sign[@]}" --options runtime "$app"
codesign --verify --deep --strict --all-architectures "$app"
image="$work/$name"
create_mac_image "$app" "$image"
identifier=$(node -p "require('./src-tauri/tauri.conf.json').identifier")
"${sign[@]}" --identifier "$identifier.dmg" "$image"
codesign --verify --strict "$image"
security delete-keychain "$keychain"
created=no

# Only the outer container goes to Apple. A successful tool exit alone
# does not establish that the submission was accepted.
key="$work/AuthKey.p8"
printf '%s' "$ODE_MAC_KEY_BASE64" | base64 -D > "$key"
unset ODE_MAC_KEY_BASE64
auth=(--key "$key" --key-id "$ODE_MAC_KEY_ID")
if [[ "${ODE_MAC_KEY_TYPE:-team}" == team ]]; then auth+=(--issuer "$ODE_MAC_ISSUER_ID"); fi
xcrun notarytool submit "$image" "${auth[@]}" --wait --timeout 30m --output-format json > "$work/result.json"
rm "$key"
node -e '
  const { id, status } = require(process.argv[1]);
  console.log("Apple notarization submission", id, status);
  if (!id || status !== "Accepted") process.exit(1);
' "$work/result.json"
xcrun stapler staple "$image"
bash scripts/verify-macos-dmg.sh "$image" --notarized "$ODE_MAC_TEAM_ID"
# Distinguish verified releases from ad-hoc images so download pages never
# present an unsigned release as a trusted installer.
notarized_image="${image%.dmg}-notarized.dmg"
mv "$image" "$notarized_image"
image="$notarized_image"
checksum_mac_image "$image"
mkdir dist-notarized
mv "$image" "$image.sha256" dist-notarized/
