#!/bin/bash
# Run only on a disposable hosted Mac after the source and build number checks.
set -euo pipefail
set +x
root=$PWD
archive="$RUNNER_TEMP/Formulus.xcarchive"
args=(-workspace Formulus.xcworkspace -scheme Formulus -configuration Release
      -destination 'generic/platform=iOS' -archivePath "$archive" -quiet archive)
if [[ "$1" == unsigned ]]; then
  (cd formulus/ios && xcodebuild "${args[@]}" CODE_SIGNING_ALLOWED=NO)
  python3 scripts/ios/verify.py "$archive/Products/Applications/Formulus.app" "$archive/dSYMs"
  exit 0
fi
[[ "$1" == sign && "$GITHUB_REPOSITORY" == OpenDataEnsemble/ode &&
   "$GITHUB_RUN_ATTEMPT" == 1 && "$GITHUB_REF_PROTECTED" == true ]] || exit 1
: "${IOS_P12:?Missing distribution certificate}" "${IOS_P12_PASSWORD:?Missing certificate password}"
: "${IOS_PROFILE:?Missing App Store profile}" "${STORE_TEAM_ID:?Missing team}" "${IOS_BUNDLE_ID:?Missing bundle ID}"
export -n IOS_P12 IOS_P12_PASSWORD IOS_PROFILE
work=$(mktemp -d)
chain="$work/formulus.keychain-db"
profile=""
security list-keychains -d user > "$work/old-list"
cleanup() {
  set +e
  python3 - "$work/old-list" <<'PY'
import pathlib, shlex, subprocess, sys
paths = shlex.split(pathlib.Path(sys.argv[1]).read_text())
subprocess.run(["security", "list-keychains", "-d", "user", "-s", *paths], check=True)
PY
  security delete-keychain "$chain" 2>/dev/null
  if [[ -n "$profile" ]]; then rm -f "$profile"; fi
  rm -rf "$work"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
(
  umask 077
  printf %s "$IOS_P12" | base64 -D > "$work/app.p12"
  printf %s "$IOS_PROFILE" | base64 -D > "$work/app.mobileprovision"
)
security cms -D -i "$work/app.mobileprovision" > "$work/profile.plist"
uuid=$(python3 - "$work" <<'PY'
from datetime import datetime, timezone
import os, pathlib, plistlib, re, sys
root = pathlib.Path(sys.argv[1])
p = plistlib.loads((root / "profile.plist").read_bytes())
team, bundle = os.environ["STORE_TEAM_ID"], os.environ["IOS_BUNDLE_ID"]
e = p["Entitlements"]
if (p["ExpirationDate"] <= datetime.now(timezone.utc).replace(tzinfo=None)
        or p.get("ProvisionedDevices") or p.get("ProvisionsAllDevices")
        or e.get("get-task-allow") or not e.get("beta-reports-active")
        or "iOS" not in p["Platform"] or team not in p["TeamIdentifier"]
        or e.get("com.apple.developer.team-identifier") != team
        or e.get("application-identifier") != p["ApplicationIdentifierPrefix"][0] + "." + bundle
        or not re.fullmatch(r"[A-Fa-f0-9-]{36}", p["UUID"])):
    raise SystemExit("Check the existing iOS App Store profile, team, app and expiration")
options = dict(method="app-store-connect", destination="export", signingStyle="manual",
               signingCertificate="Apple Distribution", teamID=team, uploadSymbols=True,
               manageAppVersionAndBuildNumber=False, provisioningProfiles={bundle: p["UUID"]})
(root / "options.plist").write_bytes(plistlib.dumps(options))
print(p["UUID"])
PY
)
profiles="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
mkdir -p "$profiles"
[[ ! -e "$profiles/$uuid.mobileprovision" ]] || exit 1
profile="$profiles/$uuid.mobileprovision"
cp "$work/app.mobileprovision" "$profile"
password=$(openssl rand -hex 32)
security create-keychain -p "$password" "$chain"
security set-keychain-settings -lut 3600 "$chain"
security unlock-keychain -p "$password" "$chain"
security import "$work/app.p12" -k "$chain" -P "$IOS_P12_PASSWORD" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$password" "$chain" >/dev/null
security list-keychains -d user -s "$chain"
unset password IOS_P12 IOS_P12_PASSWORD IOS_PROFILE

# Scope signing to Formulus Release. CocoaPods targets must not inherit an app profile.
(
  cd formulus/ios
  PROFILE_UUID="$uuid" bundle exec ruby -rxcodeproj -e '
    project = Xcodeproj::Project.open("Formulus.xcodeproj")
    target = project.targets.find { |t| t.name == "Formulus" }
    config = target.build_configurations.find { |c| c.name == "Release" }
    raise "Unexpected team" unless config.build_settings["DEVELOPMENT_TEAM"] == ENV.fetch("STORE_TEAM_ID")
    config.build_settings.update("CODE_SIGN_STYLE"=>"Manual", "CODE_SIGN_IDENTITY"=>"Apple Distribution",
      "CODE_SIGN_IDENTITY[sdk=iphoneos*]"=>"Apple Distribution",
      "PROVISIONING_PROFILE_SPECIFIER"=>ENV.fetch("PROFILE_UUID"))
    project.save
  '
  xcodebuild "${args[@]}"
)
python3 scripts/ios/verify.py "$archive/Products/Applications/Formulus.app" "$archive/dSYMs"
xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$work/options.plist" \
  -exportPath "$work/export" -quiet
ipa="$RUNNER_TEMP/Formulus.ipa"
cp "$work/export/Formulus.ipa" "$ipa"
ditto -x -k "$ipa" "$work/exported"
app="$work/exported/Payload/Formulus.app"
cmp "$app/embedded.mobileprovision" "$work/app.mobileprovision"
python3 "$root/scripts/ios/verify.py" "$app" "$archive/dSYMs"
