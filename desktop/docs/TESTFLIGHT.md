# ODE Desktop for TestFlight

Use **Actions → ODE Desktop TestFlight → Run workflow** after the workflow
reaches the default branch. This is a separate path from the
[direct download](MACOS_DISTRIBUTION.md). No step creates a GitHub release,
changes its assets, submits a public version for review or invites testers.

## Choose the source

- Select `dev` to test the latest reviewed changes. The marketing version is
  the greater of `desktop/testflight-version.txt` and the Desktop source
  version. With source 1.4.0, the initial beta is 1.4.1. When source reaches
  1.5.0 the same file yields 1.5.0. Change the file in a reviewed PR to start
  a later beta. The override only exists in the runner checkout.
- For a release candidate from a stable tag, first align the Desktop package,
  Tauri config, Cargo manifest and lockfile, and Synkronus client header in
  the normal release PR. Dispatch on the exact matching tag, for example
  `gh workflow run desktop-testflight.yml --ref v1.5.0 -f mode=build`.
  The tag must contain this workflow. A mismatch or prerelease tag fails.
  Never create a public release just to test this path.

One workflow run number supplies `CFBundleVersion` across both paths. Gaps
are expected because PRs and rehearsals also consume numbers. Always start
a **new dispatch** to retry an upload. Re-running an old job cannot upload.
Check the highest existing Mac build number in App Store Connect before
first use, after a workflow replacement or after an out-of-band upload.
Set the repository variable `DESKTOP_APPLE_BUILD_OFFSET` to a nonnegative
integer if needed so the next sum is higher. Never lower the offset. This
sequence stops above 9999. Coordinate a new numbering scheme before then.

If the Apple silicon queue is delayed, select **Use a hosted Intel Mac**
when starting a new run. For the CLI, add `-f use_intel=true`. This selects
the host for the entire run. Both hosts produce a universal app and verify
the Intel and Apple silicon slices. Check the existing run before starting
another upload.

## Configure the publisher environment

The publisher creates the GitHub environment `desktop-testflight`. Restrict
deployments to protected `dev` and reviewed stable version tags. Require an
independent reviewer, prevent self-review and disable administrator bypass.
Review the exact target revision and run mode before approving. Use a fresh
GitHub-hosted Mac. Keep credentials exclusively in that environment.

- Set `STORE_TEAM_ID` as an environment variable or secret to the ten-character
  Apple Team ID. If both are present, they must agree. The App Store Connect
  key ID is a different value.
- Set `STORE_APP_P12` and `STORE_INSTALLER_P12` to base64-encoded PKCS#12
  exports with private keys for Apple Distribution or Mac App Distribution
  and Mac Installer Distribution respectively. Set `STORE_APP_PASSWORD`
  and `STORE_INSTALLER_PASSWORD` to their export passwords.
- Set `STORE_PROFILE` to the base64-encoded Mac App Store Connect provisioning
  profile for the app certificate and `org.opendataensemble.custodian`.
  The preview's `.sandbox` identifier cannot be used.
- Use an authorized App Store Connect **team** API key with upload access.
  Set `STORE_API_KEY` to the base64-encoded private P8 file and provide
  `STORE_KEY_ID` and `STORE_ISSUER_ID`. This workflow requires an issuer.
  Keep Developer ID credentials for direct downloads separate.

## Check signing before a full build

Dispatch `diagnose` on protected `dev` to check the actual signing exports
and provisioning profile on a fresh GitHub Mac. The diagnostic job receives
only the profile, team and signing identities. It imports them into a
temporary keychain, checks the profile team and exact authorized certificate,
then signs a disposable local app and installer with the same commands as
the upload job. It verifies the entitlements, bundle permissions and installer
fingerprint. The probe is never launched, published or kept. This skips
the Desktop build and uses no App Store Connect API key. Only the actual
Desktop package can be validated or uploaded to App Store Connect.

A profile team error occurs before certificate selection. Compare the
profile's team with the configured membership. A certificate authorization
error means the imported leaf is absent from the profile. A missing or
ambiguous OU is reported separately from a team mismatch. Successful
diagnostics still require a fresh `validate` or `upload` dispatch to test
Apple's servers.

After the workflow reaches `dev`, run the diagnostic from any directory
with the GitHub CLI signed in to an account with workflow access.

```powershell
gh workflow run desktop-testflight.yml -R OpenDataEnsemble/ode --ref dev -f mode=diagnose
```

Use the run URL to check that the signing job ran and passed. The normal
workflow uses the existing environment rules. It needs no temporary branch
lock or deployment policy changes.

## Rehearse and upload

1. Start with **build**. This is also the only path available on PRs. Check
   the summary and artifact for the version, build, commit and archive digest.
   The ad-hoc archive is a CI input. Do not distribute it to testers.
2. Run **validate** to check real signing and Apple validation without
   uploading a build to TestFlight. Confirm that the app record belongs to
   the publisher, agreements are current and the category is appropriate
   (the bundle uses Productivity).
3. Run **upload** on the intended ref. Each dispatch rebuilds, so verify
   the SHA again. The new package must pass validation before upload.
   Inspect the run summary and download the record artifact for the
   exact revision and signed package SHA-256. The app also records
   `ODEGitCommit` and `ODEWorkflowRun` in its signed Info.plist.
4. In App Store Connect check processing, resolve any export compliance
   questions and verify the version and build. Upload success alone does
   not mean the build is approved for external testing.
5. Start with internal testers. On both architectures check launch, folder
   access after restart, Keychain, offline edits, attachments, pull and push,
   backup and export using disposable data. See the
   [workspace recovery checklist](MAC_SANDBOX.md). The Store edition
   excludes the CLI and Workbench. Confirm the pilot can use data
   management alone before requesting external beta review.
6. For public distribution, select the matching processed build on the
   macOS version page and complete App Review and release separately.
   A 1.4.1 beta cannot be relabeled as 1.5.0. Check the version in About
   after installation.

For external testing, provide the server URL and steps for testing sync in
the private review notes. Use a dedicated account with sample data and enter
credentials only in the sign-in fields. Keep credentials out of the
**What to Test** instructions. While the group’s build is
**Waiting for Review**, external testers may see **No Builds Available**.
After approval, use **Notify Testers** if automatic notification was off.
See [Apple’s external testing guide](https://developer.apple.com/help/app-store-connect/test-a-beta-version/invite-external-testers/).

## Troubleshooting

If the terminal disconnects, the GitHub job may still be running. Check
the run URL or use these commands from any directory in PowerShell.

```powershell
gh run list -R OpenDataEnsemble/ode --workflow desktop-testflight.yml --event workflow_dispatch --limit 5
$runId = Read-Host 'Run ID'
gh run view $runId -R OpenDataEnsemble/ode
```

Enter the number from the run URL when prompted. Before retrying an
upload, check the upload step and **TestFlight → Build Uploads** for that
build number. A pending beta review needs no new upload.

If validation fails, inspect the log, fix the cause and dispatch again.
For a signing identity error, check the indicated app or installer export
in Keychain Access. Confirm its certificate type, Organizational Unit
(`STORE_TEAM_ID`), expiry, trust chain and matching private key. The name
shown by Keychain need not contain the Team ID. The signed package must
use the selected installer certificate. The signing job puts the temporary
keychain on the user search list so codesign can build its trust chain,
then restores the original list. It reads signed entitlements as XML and
checks the installer’s leaf fingerprint after signing with the full
certificate name. Do not paste certificates, passwords or keychain dumps
into workflow logs or issues.

If the bundle permission check fails, inspect the reported path and mode.
Every user needs read access to the installed files and execute access to
directories and the app binary. The signing job installs the embedded
profile with mode `0644` and creates signature files under `umask 022`.
Keep the original profile, private keys and API credentials private.

To stop a pilot, expire the build in TestFlight, suspend environment
approvals and preserve test workspace backups. The GitHub DMG remains
unchanged.

See [Apple build uploads](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/)
and [Tauri App Store distribution](https://v2.tauri.app/distribute/app-store/).
