#!/bin/bash
set -euo pipefail
set +x
umask 077
[[ "$GITHUB_REPOSITORY" == OpenDataEnsemble/ode && "$GITHUB_REF_PROTECTED" == true &&
   "$GITHUB_RUN_ATTEMPT" == 1 && "$STORE_KEY_ID" =~ ^[A-Z0-9]{10}$ &&
   "$STORE_ISSUER_ID" =~ ^[a-fA-F0-9-]{36}$ ]] || exit 1
case "$1" in
  validate) command=--validate-app ;;
  upload) command=--upload-app ;;
  *) exit 1 ;;
esac
ipa="$RUNNER_TEMP/Formulus.ipa"
test -s "$ipa"
digest=$(shasum -a 256 "$ipa" | awk '{print $1}')
if [[ "$1" == upload ]]; then
  [[ "$digest" == "$VALIDATED_DIGEST" ]] || exit 1
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export -n STORE_API_KEY
cd "$work"
mkdir private_keys
printf %s "${STORE_API_KEY:?Missing team API key}" | base64 -D > "private_keys/AuthKey_${STORE_KEY_ID}.p8"
unset STORE_API_KEY
xcrun altool "$command" --type ios --file "$ipa" --apiKey "$STORE_KEY_ID" --apiIssuer "$STORE_ISSUER_ID"
echo "digest=$digest" >> "$GITHUB_OUTPUT"
echo "Formulus $VERSION ($BUILD) at $GITHUB_SHA. Operation $1 succeeded. IPA SHA-256 $digest" >> "$GITHUB_STEP_SUMMARY"
