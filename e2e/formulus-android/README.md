# Check an offline draft inside Formulus

Open the **Formulus UI** check on a pull request or run it on a selected branch. It builds the checked-out Formplayer into a debug APK, starts Metro and installs the app on a fresh Android 35 emulator. The test uses a synthetic offline app and form. First launch moves the fixture into the default profile. The button opens the form through the injected Formulus API.

Review the artifact for the tested commit within seven days. Record the run link, commit and result in the release checklist.

| Image | What to check |
| --- | --- |
| 01-form | Visit code is readable and empty inside the form. |
| 02-entered | ODE150 is visible when editing. Check for keyboard overlap. |
| 03-draft | After stopping and reopening Formulus, a saved draft can be resumed. |
| 04-resumed | The input still contains ODE150 without retyping. |

A failure screen is diagnostic evidence only. A missing image, wrong value or obscured control needs investigation. Recheck the replacement commit. The driver looks up enabled controls by accessibility text and verifies the edit field in a WebView. It does not check visual layout, a signed upgrade, a second profile, iOS or server sync. Keep those checks in the physical device exercise.

Run `node --test e2e/formulus-android/screen.test.mjs` to check the selectors without a device. The emulator script is confined to disposable hosted runners.
