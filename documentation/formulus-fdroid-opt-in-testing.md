# Formulus opt-in testing with F-Droid

Start with the [Formulus Android release rules](../formulus/android/ANDROID_RELEASE.md).
The published v1.4.0 recipe at source commit
`ab6898b2b2ff310bcc4e133db3492ed8bdb0ae30` uses
`org.opendataensemble.formulus`, a suggested version code of 111, and
codes 108 through 111 for `armeabi-v7a`, `arm64-v8a`, `x86` and
`x86_64`, respectively. Public artifacts shared the F-Droid signing identity
in the stable inspection. Verify the candidate separately.

## Choose an opt-in route

| Route | Stable protection | Ownership and limits |
| --- | --- | --- |
| Non-suggested build in the existing repository | Keep the stable suggestion pinned. Confirm ordinary clients still recommend stable while testers manually select the compatible candidate. | F-Droid maintainers must agree to the recipe and prevent the update policy from advancing the suggestion. Prerelease builds must be reproducible, and indexing can lag. |
| Separate opt-in repository | Ordinary clients do not see the candidate unless the user adds the test repository. | A maintainer must own hosting, signed indexes, availability and removal. A separate repository key does not grant permission to update an installed APK. An APK signed with an incompatible key needs a distinct app identity or a clean disposable device. |

Evaluate the non-suggested route first if maintainers can protect the
stable recommendation and reproduce the candidate. Otherwise use a separate
private test repository only after ownership and signing compatibility are
settled. Preserve the stable metadata and signing material during rehearsal.

## Rehearse before inviting testers

1. Record the exact candidate tag, commit, package name, ABI, version code and
   signer for each artifact. Compare with stable before attempting an upgrade.
   Stop on an incompatible signer, package mismatch, unsupported ABI or a
   candidate code that cannot upgrade the installed build.
2. Run `python3 scripts/test-fdroid-opt-in-model.py` from the repository root.
   The model uses hypothetical codes 112 through 115 and compares the stable
   ceiling of 111 with an incorrectly raised ceiling. It does not exercise
   F-Droid's client, a signed index, or an installed app.
3. On a disposable device, save a synthetic offline draft and its attachment
   on the verified stable build. Add or select the approved candidate and
   confirm that a stable-only client still sees stable. Record any index delay.
4. Upgrade the opted-in device, resume the draft, and compare the attachment
   bytes and record identity before syncing to the disposable project.
5. To leave the test, stop following the candidate and verify server receipt
   before considering removal. A lower version code will not normally replace
   an installed higher-code version. Prefer waiting for a compatible higher
   stable build. Protect pending work and avoid uninstalling a production app
   to resolve a signing mismatch.

Signed index rehearsal, physical-device persistence, and publisher decisions
remain outstanding. See [F-Droid build metadata](https://f-droid.org/docs/Build_Metadata_Reference/)
and [repository setup and recommendation rules](https://f-droid.org/en/docs/Setup_an_F-Droid_App_Repo/).
