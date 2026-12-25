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
