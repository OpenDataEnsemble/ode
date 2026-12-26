#!/usr/bin/env bash
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || exit 1
apk="$RUNNER_TEMP/formulus-debug.apk"
[[ -s "$apk" ]] || { echo "::error::Missing the Formulus debug APK from the build job."; exit 1; }
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:?Android SDK is missing}}"
# The SDK used by Gradle can be installed without its tools being on PATH.
export PATH="$sdk/cmdline-tools/latest/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
for tool in sdkmanager avdmanager adb node timeout; do
  command -v "$tool" || { echo "::error::Cannot find $tool on the Android runner"; exit 1; }
done
image='system-images;android-35;google_apis;x86_64'
sdkmanager 'platform-tools' 'emulator' "$image"

# Keep the SDK tools and emulator on the same AVD registry, regardless of runner defaults.
export ANDROID_USER_HOME="$RUNNER_TEMP/ode-android"
export ANDROID_EMULATOR_HOME="$ANDROID_USER_HOME"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
avdmanager create avd -n ode -k "$image" -d pixel -p "$ANDROID_AVD_HOME/ode.avd" <<< no
devices=$("$sdk/emulator/emulator" -list-avds)
if [[ ! -s "$ANDROID_AVD_HOME/ode.ini" || ! -s "$ANDROID_AVD_HOME/ode.avd/config.ini" ]] ||
   ! grep -Fxq ode <<< "$devices"; then
  echo "::error::Android could not find the ode device in $ANDROID_AVD_HOME."
  printf 'Emulator devices:\n%s\n' "$devices"
  avdmanager list avd || true
  exit 1
fi
if [[ ! -c /dev/kvm ]]; then
  echo "::error::Android emulator requires KVM on this runner"
  exit 1
fi
if [[ ! -r /dev/kvm || ! -w /dev/kvm ]]; then
  sudo chgrp "$(id -gn)" /dev/kvm
  sudo chmod g+rw /dev/kvm
fi
"$sdk/emulator/emulator" -accel-check
adb start-server
device=(adb -s emulator-5554)
"$sdk/emulator/emulator" -avd ode -port 5554 -no-window -no-audio -no-boot-anim \
  -no-snapshot -gpu swiftshader -accel on -cores 2 -memory 2048 \
  > "$RUNNER_TEMP/emulator.log" 2>&1 &
emulator=$!
cleanup() {
  if [[ $? != 0 ]]; then
    timeout 10 adb devices -l || true
    df -h "$HOME" || true
    tail -n 80 "$RUNNER_TEMP/emulator.log" || true
  fi
  kill "$emulator" 2>/dev/null || true
}
trap cleanup EXIT

deadline=$((SECONDS + 300))
while true; do
  if ! kill -0 "$emulator" 2>/dev/null; then
    status=0
    wait "$emulator" || status=$?
    reason=$(grep -Ei 'PANIC|FATAL|ERROR' "$RUNNER_TEMP/emulator.log" | tail -n 1 || true)
    echo "::error::The emulator exited before Android finished starting (exit $status). ${reason:-Check the emulator log.}"
    exit 1
  fi
  state=$(timeout 5 "${device[@]}" get-state 2>/dev/null || true)
  if [[ "$state" == device ]]; then
    boot=$(timeout 5 "${device[@]}" shell getprop sys.boot_completed 2>/dev/null || true)
    if [[ "${boot%$'\r'}" == 1 ]]; then break; fi
  fi
  if (( SECONDS >= deadline )); then
    echo "::error::Android did not finish booting within five minutes. Last ADB state: ${state:-disconnected}."
    exit 1
  fi
  sleep 2
done
"${device[@]}" shell input keyevent KEYCODE_WAKEUP
"${device[@]}" shell wm dismiss-keyguard
"${device[@]}" install -g "$apk"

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
for image in 01-form 02-entered 03-draft 04-resumed; do
  test -s "ui-evidence/$image.png" || { echo "::error::Missing screenshot $image.png"; exit 1; }
done
echo "Recovered ODE150 after restarting Formulus on Android API 35 at $GITHUB_SHA." >> "$GITHUB_STEP_SUMMARY"
