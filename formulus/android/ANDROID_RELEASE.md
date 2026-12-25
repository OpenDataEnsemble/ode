# Android release: Google Play and F-Droid

Formulus ships from one FOSS codebase. Play Store, GitHub sideloads, and F-Droid use the same dependency patches and build steps; packaging and version-code handling differ by channel.

## Shared release prep

1. Set `versionCode` in `app/build.gradle` to the next four-code block (`40`, `44`, `48`, …), and set both iOS `CURRENT_PROJECT_VERSION` values to the same number. `pnpm run sync:version` updates the Android `versionName` from `package.json`; it does not choose a build number.
2. From `formulus/`:
   ```sh
   pnpm install --frozen-lockfile
   pnpm run vendor:notifee
   pnpm run patch:android-foss
   pnpm run generate
   ```
3. Tag the release commit on the upstream repo, e.g. `v1.0.2` (F-Droid update checks use stable tags matching `v[\d.]+$`).
4. For a release that touches Android packaging, verify both outputs locally or in CI:
   - ARM-universal (`armeabi-v7a` + `arm64-v8a`) release APK and AAB for GitHub/Play
   - single-ABI APK path via `-PabiFilters=<abi>` for all four F-Droid ABIs

## Google Play

- **Artifact:** Android App Bundle (AAB) — `./gradlew bundleRelease` in `formulus/android/`.
- **ABIs:** `armeabi-v7a` and `arm64-v8a`, covering 32-bit and 64-bit ARM physical devices. x86/x86_64 are omitted from Play distribution.
- **CI:** GitHub Actions builds `bundleRelease` on `main`, `dev`, and GitHub Releases; uploads the AAB artifact and attaches it to releases.
- **versionCode:** Uses `defaultConfig.versionCode` in the AAB (single code per release).
- **Signing:** See [SIGNING_CONFIG.md](./SIGNING_CONFIG.md). CI uses repository secrets; local builds use `android/local.properties`.

## GitHub Releases / direct sideloads

- **Artifact:** One signed **ARM-universal APK** containing `armeabi-v7a` and `arm64-v8a` for manual installs and updaters such as Obtainium.
- **Gradle:** `assembleRelease` emits the ARM-universal APK for normal/release builds; x86/x86_64 are omitted to avoid carrying emulator-focused native libraries in direct downloads.
- **Why:** A single sideload artifact avoids wrong-ABI selection and cross-ABI `versionCode` downgrade/update failures.
- **versionCode:** Uses `defaultConfig.versionCode` unchanged.

## F-Droid

- **Artifact:** One APK per ABI, built from source by F-Droid. F-Droid retains `armeabi-v7a`, `arm64-v8a`, `x86`, and `x86_64` even though normal GitHub/Play builds use only ARM.
- **Metadata:** `fdroiddata/metadata/org.opendataensemble.formulus.yml` — four builds with `abiFilters`. `VercodeOperation` derives their codes as source `versionCode + 0`, `+1`, `+2`, and `+3`.
- **Gradle:** F-Droid passes `-PabiFilters=<abi>` and replaces the source `versionCode` with the derived code for each single-ABI build. This path keeps ABI-specific outputs only for F-Droid.
- **Init steps:** Same as shared prep above (`vendor:notifee`, `patch:android-foss`, `generate`).

After tagging, update the metadata commit SHA and version fields, then open/update the fdroiddata merge request.

## Version codes

| Channel | versionCode when the upstream base is `40` |
|---------|--------------------------------------------|
| Play AAB | `40` |
| GitHub universal APK | `40` |
| iOS build number (`CURRENT_PROJECT_VERSION`) | `40` |
| F-Droid `armeabi-v7a` / `arm64-v8a` / `x86` / `x86_64` | `40` / `41` / `42` / `43` |

### Four-code block policy

Use upstream base codes `40`, `44`, `48`, `52`, and so on. Each distinct APK/AAB shipped on a GitHub Release or uploaded to Play advances to the next block; ordinary branch CI artifacts do not consume a block. F-Droid can then safely consume the release base and the following three codes for a stable release.

- After base `40` (F-Droid block `40`–`43`), the next distinct APK/AAB uses base `44`.
- A stable release may retain its pre-release base only when it promotes the exact same app build rather than uploading a newly built Play artifact.
- Before releasing, verify that the chosen base is greater than every code already uploaded to Google Play and greater than the previous F-Droid block. If an external channel is unexpectedly ahead, choose the next multiple of four above its highest code.
- Keep both iOS `CURRENT_PROJECT_VERSION` values equal to the Android base. iOS build numbers need not be consecutive, so advancing by four is valid.
- Do **not** apply per-ABI `versionCodeOverride` to the normal GitHub universal build.
- Run `pnpm run validate:native-versions`; CI runs the same check and rejects a base that is not divisible by four or Android/iOS version drift.

### Reconcile release branches before allocating a build number

Build numbers are independent of marketing versions. Compare the reviewed
main and dev commits before preparing a release candidate.

Inspect the following sources on both branches:

- `formulus/android/app/build.gradle`: versionCode and versionName.
- `formulus/ios/Formulus.xcodeproj/project.pbxproj`: both build-number
  and marketing-version configurations.
- `formulus/package.json`: marketing version.
- `.github/workflows/prepare-next-formulus-build-code.yml`: next-code
  preparation and target branch configuration.

A previous release may have reserved a newer block on main without
returning that reservation to dev. Reconcile the reservation through
a reviewed change before allocating another candidate.

Change only the required version fields. Preserve unrelated Android
and iOS configuration.

From the formulus directory, run
`node scripts/validateNativeVersions.js`.

In an isolated source copy, run
`node scripts/bumpNativeBuildCode.js` followed by
`node scripts/validateNativeVersions.js`.

The bump script advances the base by four by default. Its output is
an arithmetic proposal, not confirmation of external availability.

The preparation workflow supports dry-run execution for main and dev.
Use an authorized invocation with `dry_run: true` when remote rehearsal
is required. Verify that no reservation pull request is created.

### Publisher verification and allocation checklist

Repository history and successful native-version validation do not
establish external build-number availability.

| Channel | Required evidence | Reviewer |
| --- | --- | --- |
| Google Play | Highest uploaded code across all tracks, including drafts and inactive releases | Authorized Play publisher |
| GitHub Releases | Highest distributed APK/AAB code, including prereleases | Release maintainer |
| F-Droid | Highest published or reserved ABI-specific code, including pending metadata changes | F-Droid maintainer |
| Apple | Highest relevant uploaded build number, including TestFlight and App Store records | Authorized Apple publisher |

Record the reviewed commit, verification date, channel maximum,
reviewer and sanitized evidence reference. Do not include credentials
or private account information.

Before approving a candidate:

- [ ] Verify the highest consumed or reserved code across all channels.
- [ ] Reconcile outstanding reservations and branch differences.
- [ ] Select an available four-code block above consumed codes and
  conflicting reservations.
- [ ] Confirm Android and both iOS build numbers match.
- [ ] Validate marketing versions independently.
- [ ] Obtain authorized publisher and release-maintainer approval.
- [ ] Record the approved block, candidate commit and evidence reference.

For a verified maximum H, the next aligned base above it is
`4 * (floor(H / 4) + 1)`. Account for outstanding reservations before
approving that base.

An existing reservation may be used only after confirming its ownership,
availability and intended candidate.

Each distinct distributed release candidate consumes its approved block.
A replacement binary requires a fresh approved block. Ordinary branch
CI artifacts do not consume a block.

A stable release may retain a prerelease number only when promoting
the exact same build and the distribution channel permits it.

After each published candidate, review the generated next-code pull
request, reconcile the reservation into the integration branch and
repeat external availability checks.

If any channel cannot be verified, hold the allocation. Do not publish
or upload artifacts based solely on repository-level rehearsal.

### Example: native build-number reconciliation rehearsal

A repository-only rehearsal on 25 December 2026 used these references:

- Main: `ae779b5cc5c1337dbe63770225e244bcf1e6f317`
- Dev: `8220391b76a75cf737873e799655f6b44fd47653`

The main-only reservation in
[#957](https://github.com/OpenDataEnsemble/ode/pull/957)
advanced the native base from 108 to 112.

| Rehearsal | Android | iOS Debug/Release | F-Droid block | Result |
| --- | --- | --- | --- | --- |
| Main baseline | 112 | 112 | 112-115 | Passed |
| Dev baseline | 108 | 108 | 108-111 | Passed |
| Main next-code proposal | 116 | 116 | 116-119 | Passed |
| Dev next-code proposal | 112 | 112 | 112-115 | Passed |
| Reconciled dev | 112 | 112 | 112-115 | Passed |
| Reconciled next-code proposal | 116 | 116 | 116-119 | Passed |

The existing bump and validation scripts were executed against isolated
source copies. Reconciliation changed only the Android build code and
both iOS build-number fields. The marketing version remained 1.4.0.

No release branches were modified, tags created, production numbers
reserved or publishing workflows triggered.

**Outcome:** repository-level validation passed. External availability
and publisher approval remain pending. Neither 112-115 nor 116-119
is approved for a new release by this rehearsal.

See [#1141](https://github.com/OpenDataEnsemble/ode/issues/1141)
for release-specific verification and approval status.

### Migration from the old split APKs

The `1.3.0` F-Droid builds used codes `35`–`38`, while old `1.3.1` GitHub split APKs could use codes `36`–`39`. Base `40` is therefore the first code that upgrades every old GitHub split and starts a non-overlapping F-Droid block. The already-tagged `v1.3.1` source remains unsuitable for a new F-Droid build at base `36`; F-Droid should resume from the next stable tag containing this corrected base.
