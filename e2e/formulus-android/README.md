# Check an offline draft inside Formulus

Open the **Formulus UI** check on a pull request or run it on a selected branch. It packages Formulus and the checked-out Formplayer in a debug APK and verifies that both are present before starting a fresh Android 35 emulator. The app runs without a Metro server. First launch moves a synthetic offline app and form into the default profile. The button opens the form through the injected Formulus API.

The emulator runs on a separate machine so the native build and Gradle caches do not compete with the Android device for disk space. Re-running just the failed emulator job uses the same debug APK from that workflow run. If the APK has expired, re-run both jobs.

If Android fails to start, check the emulator log, available disk space and ADB device list at the end of the failed step. Screenshots are available only once the test reaches the app. Capture and upload are optional. The test must still verify each character and recover ODE150 after restart.

If available, review the artifact for the tested commit within seven days. Record the run link, commit and result in the release checklist.

| Image | What to check |
| --- | --- |
| 01-form | Visit code is readable and empty inside the form. |
| 02-entered | ODE150 is visible when editing. Check for keyboard overlap. |
| 03-draft | After stopping and reopening Formulus, a saved draft can be resumed. |
| 04-resumed | The input still contains ODE150 without retyping. |

A failure screen is diagnostic evidence only. Check missing images on a device. Investigate wrong values and obscured controls. Recheck the replacement commit. The driver looks up enabled controls by accessibility text and verifies the edit field in a WebView. It does not check visual layout, a signed upgrade, a second profile, iOS or server sync. Keep those checks in the physical device exercise.

Run `node --test e2e/formulus-android/screen.test.mjs` to check the selectors without a device. The emulator script is confined to disposable hosted runners.
