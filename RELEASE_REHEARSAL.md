# Release version alignment and rehearsal

Use this procedure alongside the [release process](RELEASE.md)
and the release checklist tracked in
[#1138](https://github.com/OpenDataEnsemble/ode/issues/1138).

Rehearsal does not authorize publishing, reserving build numbers,
creating release tags or submitting packages to a Store.

## Version source inventory

Record the approved source commit, release version, native build-code
block and publishing scope before changing release files.

The following values are illustrative, not approved allocations.

| Source | Reviewed baseline | Candidate |
| --- | --- | --- |
| Formulus package.json | 1.4.0 | 1.5.0 |
| Android versionName | 1.4.0 | 1.5.0 |
| Android versionCode | dev: 108; main: 112 | Approved unused block |
| iOS MARKETING_VERSION | 1.4.0 | 1.5.0 |
| iOS CURRENT_PROJECT_VERSION | dev: 108; main: 112 | Approved native code |
| Desktop package.json | 1.4.0 | 1.5.0 |
| Desktop tauri.conf.json | 1.4.0 | 1.5.0 |
| Desktop Cargo.toml | 1.4.0 | 1.5.0 |
| Desktop package in Cargo.lock | 1.4.0 | 1.5.0 |
| Desktop synkConstants.ts | 1.4.0 | 1.5.0 |
| Portal package.json | 1.4.0 | 1.5.0 |
| CLI versioninfo.json | 1.4.0.0 | 1.5.0.0 |
| CLI default runtime | 1.4.0 | Align or inject release version |
| Server default runtime | 1.0.0 | Verify tag injection |
| Server Windows resources | 1.0.24.0 | Confirm packaging scope |
| Desktop testflight-version.txt | 1.4.1 | Preserve development override |
| Desktop windows-store-version.txt | 1.4.1 | Preserve development override |

Android versions are defined in formulus/android/app/build.gradle.
Both iOS configurations are defined in
formulus/ios/Formulus.xcodeproj/project.pbxproj.

Formulus and Portal derive their client versions from package.json.
Desktop maintains a separate client version constant in
desktop/src/lib/synkConstants.ts.

Verify the CLI runtime version independently of Windows resource
metadata. Correct resource metadata does not prove runtime alignment.

Independent libraries, shared packages, documentation packages and
Formplayer retain their own versions. Avoid repository-wide version
replacement.

## Reconcile main and dev

Record the exact upstream commits and inspect their differences:

    git fetch upstream main dev
    git rev-parse upstream/main upstream/dev
    git log --oneline upstream/dev..upstream/main
    git diff --name-status upstream/dev upstream/main

Compare the approved dev commit with the proposed main tree.
Classify each difference by component and required validation.

Preserve newer development changes when reconciling release metadata.
Do not replace complete native configuration files with older copies.

Keep source alignment in a dedicated reviewed pull request containing
the version diff, approved values and required validation evidence.

Repeat affected acceptance tests when application code changes after
the original rehearsal.

## Native version and build-code checks

Follow the [Android release guide](formulus/android/ANDROID_RELEASE.md)
for publisher verification and native build-code allocation.

In a disposable checkout, align the application marketing versions:

    cd formulus
    node scripts/syncNativeVersion.js

The synchronization script updates Android. Update both iOS
MARKETING_VERSION settings explicitly to match package.json.

Validate the resulting native configuration:

    node scripts/validateNativeVersions.js

After reconciling the approved native build-code block, rehearse
the next allocation:

    node scripts/bumpNativeBuildCode.js
    node scripts/validateNativeVersions.js

The allocation advances by four. For example, 112 advances to 116,
then 120, corresponding to F-Droid blocks 112-115, 116-119 and
120-123.

These examples do not establish availability. The publisher must
confirm that the selected block has not already been consumed
across the relevant distribution channels.

## Release candidate sequence

Use v1.5.0-rc.1 and v1.5.0 as illustrative candidate and stable tags.
Do not create either tag during local rehearsal.

1. Record the approved dev commit, proposed main tree and release scope.
2. Reconcile main-only changes through a dedicated reviewed pull request.
3. Validate application versions, native build codes, client headers,
   CLI runtime metadata and dependency lockfiles.
4. Confirm that the release target is supported by the next-code
   workflow. The current workflow accepts main and dev.
5. Review the expected signed Android packages, CLI binaries,
   container images, checksums and software bills of materials.
6. Verify prerelease and stable publication rules independently.
7. Rehearse the next-code allocation and reconciliation into dev.
8. Record unresolved failures and publisher decisions before approval.

### Expected workflow behavior

| Workflow | Prerelease | Stable release |
| --- | --- | --- |
| Synkronus Docker | Exact prerelease tag | Stable tag and configured aliases |
| CLI Docker | Exact prerelease tag | Stable tag and configured aliases |
| CLI binaries | Supported release assets | Supported release assets |
| Android | Signed APK and AAB | Signed APK and AAB |
| Next native code | After successful Android release job | After successful Android release job |
| Desktop TestFlight | Stable upload skipped | Protected stable upload |
| Desktop Windows Store | Stable submission skipped | Protected stable submission |

Verify these expectations against the workflow definitions at the
approved source commit.

Confirm both amd64 and arm64 image manifests. Prerelease tagging
must not replace stable aliases through release-tagging rules.

For CLI binaries, verify platform, architecture, runtime version,
Windows resource metadata where applicable, and published checksums.

The GitHub CLI release build must report the intended release
version. If compilation retains an older default runtime version,
hold the candidate until the discrepancy is resolved.

Verify software bills of materials against their corresponding
artifacts where the release workflow requires them.

For Android, verify signing, package identity, marketing version,
native build code and both APK and AAB attachments.

Missing signing configuration is a release failure, not permission
to publish an unsigned substitute.

### Reconcile the next-code pull request

After each authorized candidate release, inspect the generated
next-code pull request before preparing another candidate.

Confirm the target branch, source commit, changed files, Android
code, both iOS build numbers and associated F-Droid block.

Reconcile the accepted allocation into dev without losing newer
development changes. Confirm publisher availability again before
the next candidate.

The automation uses a shared next-code branch. Coordinate main
and dev operations to avoid concurrent updates to that branch.

A failed release attachment does not prove that its build code
remains unused. Inspect the actual publication state before
retrying or allocating another code.
