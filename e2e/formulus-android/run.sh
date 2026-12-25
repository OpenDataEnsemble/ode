#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 1
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK is missing}}"
# The SDK used by Gradle can be installed without its tools being on PATH.
export PATH="$sdk/cmdline-tools/latest/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
for tool in sdkmanager avdmanager adb pnpm node timeout curl; do
  command -v "$tool" || { echo "::error::Cannot find $tool on the Android runner"; exit 1; }
done
image='system-images;android-35;google_apis;x86_64'
sdkmanager 'platform-tools' 'emulator' "$image"
avdmanager create avd -n ode -k "$image" <<< no
if [[ ! -c /dev/kvm ]]; then
  echo "::error::Android emulator requires KVM on this runner"
  exit 1
fi
if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then
  sudo chgrp "$(id -gn)" /dev/kvm
  sudo chmod g+rw /dev/kvm
fi
"$sdk/emulator/emulator" -accel-check
"$sdk/emulator/emulator" -avd ode -port 5554 -no-window -no-audio -no-boot-anim \
  -no-snapshot -gpu swiftshader_indirect -no-metrics > "$RUNNER_TEMP/emulator.log" 2>&1 &
emulator=$!
pnpm --dir formulus exec react-native start --port 8081 --no-interactive > "$RUNNER_TEMP/metro.log" 2>&1 &
metro=$!
cleanup() {
  if [[ $? != 0 ]]; then
    tail -n 30 "$RUNNER_TEMP/emulator.log" "$RUNNER_TEMP/metro.log" || true
  fi
  kill "$metro" "$emulator" 2>/dev/null || true
}
trap cleanup EXIT

device=(adb -s emulator-5554)
timeout 240 "${device[@]}" wait-for-device
for attempt in {1..90}; do
  if [[ $("${device[@]}" shell getprop sys.boot_completed | tr -d '\r') == 1 ]]; then break; fi
  sleep 2
done
[[ $("${device[@]}" shell getprop sys.boot_completed | tr -d '\r') == 1 ]]
curl -fsS --retry 15 --retry-delay 2 --retry-connrefused --max-time 5 http://127.0.0.1:8081/status | grep -q 'packager-status:running'
"${device[@]}" shell input keyevent KEYCODE_WAKEUP
"${device[@]}" shell wm dismiss-keyguard
"${device[@]}" reverse tcp:8081 tcp:8081
"${device[@]}" install -g formulus/android/app/build/outputs/apk/debug/*.apk

# Seed only the new debug install. First launch migrates these into its default profile.
app=org.opendataensemble.formulus
"${device[@]}" shell run-as "$app" mkdir -p files/app files/forms/smoke
seed() {
  "${device[@]}" shell -T "run-as $app sh -c 'cat > files/$2'" < "e2e/formulus-android/$1"
}
seed index.html app/index.html
seed schema.json forms/smoke/schema.json
seed ui.json forms/smoke/ui.json
node e2e/formulus-android/draft.mjs
echo "Recovered ODE150 after restarting Formulus on Android API 35 at $GITHUB_SHA." >> "$GITHUB_STEP_SUMMARY"
