#!/bin/bash
# Exercise release policy and orchestration on Linux without signing assets.
set -euo pipefail
for script in scripts/*macos*.sh; do bash -n "$script"; done

mode() {
  GITHUB_EVENT_NAME=$1 GITHUB_REF=$2 ODE_MACOS_SIGNING=$3 SIGN_MACOS=$4 \
    bash scripts/macos-signing-mode.sh
}
[[ $(mode pull_request refs/pull/1/merge required true) == adhoc ]]
[[ $(mode push refs/heads/dev required true) == adhoc ]]
[[ $(mode workflow_dispatch refs/heads/dev '' true) == signed ]]
[[ $(mode workflow_dispatch refs/heads/main required false) == adhoc ]]
[[ $(mode release refs/tags/v1.0.0 '' false 2>/dev/null) == adhoc ]]
[[ $(mode release refs/tags/v1.0.0 required false) == signed ]]
if mode release refs/tags/v1 typo false 2>/dev/null ||
   mode release refs/tags/unrelated required false 2>/dev/null ||
   mode workflow_dispatch refs/heads/untrusted '' true 2>/dev/null; then
  echo 'Unexpected signing policy success' >&2
  exit 1
fi

fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
mkdir -p "$fixture"/{bin,scripts,src-tauri,dist-input,tmp}
cp scripts/{notarize-macos,macos-dmg}.sh "$fixture/scripts/"
cp src-tauri/tauri.conf.json "$fixture/src-tauri/"
cd "$fixture"
export PATH="$fixture/bin:$PATH" TMPDIR="$fixture/tmp"
# The macOS job exercises the real disk-image verifier. Stub its filesystem
# boundary here so we can also test failures after a successful submission.
cat > scripts/verify-macos-dmg.sh <<'VERIFY'
set -eu
case "$2" in
  --extract) mkdir -p "$3/ODE Desktop.app/Contents/MacOS" ;;
  --notarized) [[ "$CASE" != gatekeeper && "$(cat "$1")" == stapled ]] ;;
  *) exit 1 ;;
esac
VERIFY
cat > fake-tool <<'FAKE'
#!/bin/bash
set -eu
case "${0##*/}" in
  security)
    if [[ "$1" == find-identity && "$CASE" != wrong-team ]]; then
      echo '1) 0123456789012345678901234567890123456789 "Developer ID Application: Test (ABCDEFGHIJ)"'
    elif [[ "$1" == delete-keychain ]]; then
      echo deleted >> events
    fi ;;
  xcodebuild) echo 'Xcode 26.0' ;;
  base64) cat ;;
  shasum) shift 2; sha256sum "$@" ;;
  ditto) mkdir -p "$2" ;;
  ln) : ;;
  hdiutil) echo unsigned > "${!#}" ;;
  codesign)
    if [[ "$1" == --force ]]; then
      [[ "$CASE" != bad-signature ]] || exit 1
      basename "${!#}" >> events
    fi ;;
  xcrun)
    if [[ "$1 $2" == 'notarytool submit' ]]; then
      if [[ "$CASE" == individual ]]; then
        [[ " $* " != *' --issuer '* ]]
      else
        [[ " $* " == *' --issuer test '* ]]
      fi
      echo submit >> events
      [[ "$CASE" != timeout ]] || exit 1
      status=Accepted
      if [[ "$CASE" == rejected ]]; then status=Invalid; fi
      printf '{"status":"%s","id":"test-submission"}\n' "$status"
    elif [[ "$1 $2" == 'stapler staple' ]]; then
      [[ "$CASE" != staple ]] || exit 1
      echo stapled > "$3"
    else exit 1; fi ;;
  *) exit 1 ;;
esac
FAKE
for tool in security xcodebuild base64 shasum ditto ln hdiutil codesign xcrun; do
  cp fake-tool "bin/$tool"
  chmod +x "bin/$tool"
done
source scripts/macos-dmg.sh
name=$(mac_image_name)
notarized_name="${name%.dmg}-notarized.dmg"
export ODE_MAC_TEAM_ID=ABCDEFGHIJ ODE_MAC_CERTIFICATE_PASSWORD=test
export ODE_MAC_KEY_ID=test ODE_MAC_ISSUER_ID=test ODE_MAC_KEY_BASE64=test
export CASE ODE_MAC_KEY_TYPE=team
for CASE in missing tampered wrong-team bad-signature timeout rejected staple gatekeeper accepted mixed-issuer individual; do
  export ODE_MAC_CERTIFICATE_BASE64=test
  : > events
  echo initial > "dist-input/$name"
  (cd dist-input && sha256sum --text "$name" > "$name.sha256")
  if [[ "$CASE" == missing ]]; then unset ODE_MAC_CERTIFICATE_BASE64; fi
  if [[ "$CASE" == tampered ]]; then echo invalid >> "dist-input/$name"; fi
  if [[ "$CASE" == individual || "$CASE" == mixed-issuer ]]; then export ODE_MAC_KEY_TYPE=individual; fi
  if [[ "$CASE" == individual ]]; then unset ODE_MAC_ISSUER_ID; fi
  if bash scripts/notarize-macos.sh > result.log 2>&1; then
    [[ "$CASE" == accepted || "$CASE" == individual ]] || { echo "Unexpected success for $CASE"; exit 1; }
  else
    [[ "$CASE" != accepted && "$CASE" != individual ]] || { cat result.log; exit 1; }
    [[ ! -e dist-notarized ]]
  fi
  [[ -z $(ls -A tmp) ]]
  case "$CASE" in
    missing|tampered|mixed-issuer) [[ ! -s events ]] ;;
    wrong-team|bad-signature) [[ $(cat events) == deleted ]] ;;
    *) [[ $(cat events) == "$(printf 'ode\nODE Desktop.app\n%s\ndeleted\nsubmit' "$name")" ]] ;;
  esac
  if [[ "$CASE" == accepted ]]; then
    (cd dist-notarized && [[ ! -e "$name" ]] && sha256sum --check "$notarized_name.sha256")
    mv dist-notarized team-output
  fi
  echo "Verified $CASE"
done
(cd dist-notarized && [[ ! -e "$name" ]] && sha256sum --check "$notarized_name.sha256")
