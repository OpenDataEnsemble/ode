# ODE Desktop for macOS

## Direct downloads

Ship one disk image for Intel and Apple silicon from the same source revision.
Use the Tauri target `universal-apple-darwin` with both Rust targets installed.
The release asset prefix is `ode-desktop-darwin-universal-`. Only after Apple
accepts notarization, the ticket is stapled, and Gatekeeper checks succeed is
the image renamed `ode-desktop-darwin-universal-VERSION-notarized.dmg` and
hashed. The public Downloads page uses that exact stable-tag filename for its
primary Mac button. Ad-hoc and older architecture-specific installers remain
alternative downloads, not the recommended trusted installer.

The Desktop release workflow owns packaging. Pull requests should exercise the
same Mac build and verification steps as releases without writing release assets.
Only the publishing job needs permission to update a GitHub release.

## Acceptance checks

- Verify the disk image and inspect the app inside it on a read-only mount.
- Check the bundle identifier, version, executable architectures and code signature.
- Include the embedded Formplayer in the production frontend.
- Compute the SHA-256 checksum from the final image. Recompute it if the image changes.
- Keep the application identifier `org.opendataensemble.custodian` and existing
  workspace paths stable across the transition from single-architecture builds.

## Trust and scope

Ad-hoc signing seals the app without authenticating the publisher. Gatekeeper
can still ask users for approval. A checksum helps detect a damaged download
when compared with a trusted copy of the digest.

Developer ID signing and notarization need a publisher and separate credentials.
The Mac App Store and TestFlight need their own provisioning, sandbox testing and
review. Keep those credentials out of pull request builds. Do not change profile
storage, workspace permissions or the custom app runtime as part of packaging.

See [Tauri macOS signing](https://v2.tauri.app/distribute/sign/macos/) and
[Apple's guide to opening downloaded apps](https://support.apple.com/102445).

## Developer ID signing for direct downloads

The App Store App ID and provisioning profile are separate from direct DMG
distribution. This workflow uses a Developer ID Application identity, a
temporary keychain and an App Store Connect API key for notarization.
It never uploads a build to the Mac App Store or TestFlight.

| Trigger                                                          | Result                                                                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pull request or push                                             | Ad-hoc build, with no Apple credentials. PRs also verify the sandbox preview and the signing input checks.                                         |
| Manual run without `sign_macos`                                  | Ad-hoc build only.                                                                                                                                 |
| Manual run with `sign_macos` on `main` or `dev`                  | Requests environment approval, submits the DMG to Apple, then saves the checked image and checksum as `macos-notarized`. No release assets change. |
| Published release, repository variable `ODE_MACOS_SIGNING` unset | Existing ad-hoc DMG with a workflow warning.                                                                                                       |
| Published release, `ODE_MACOS_SIGNING=required`                  | Version tags starting with `v` require the approved signing job. The installer upload waits for success.                                           |

An unrecognized nonempty setting blocks publication. After switching to
`required`, keep the variable set. Removing it opts back into ad-hoc releases.
The workflow attaches assets to a release that has already been published.
A signing failure blocks this workflow's installer uploads across platforms.
It cannot remove existing assets or stop unrelated release workflows.

### One-time setup by the release administrators and publisher

1. Confirm the publisher is authorized to distribute ODE Desktop. Protect the
   release tags and trusted branches, including the workflow and desktop scripts.
2. Create the GitHub environment `desktop-macos-signing` before adding secrets.
   Allow only release tags matching `v*` and the trusted branches used for
   rehearsals. Require the publisher or a designated release reviewer and
   prevent self-review. The reviewer needs repository access. Review the exact
   commit, workflow, scripts and source changes before approving a run.
3. Have the publisher provision the following **environment secrets** directly
   through the approved signing setup. Keep key material out of repository
   files, issues, chat, artifacts and logs. Do not use a personal Apple password.
   Team API keys can affect other apps on that account. Use a dedicated key
   with the minimum permissions needed and follow the publisher's key policy.

| Environment secret             | Value                                                                                         |
| ------------------------------ | --------------------------------------------------------------------------------------------- |
| `ODE_MAC_CERTIFICATE_BASE64`   | Base64 of one password-protected Developer ID Application PKCS#12 export with its private key |
| `ODE_MAC_CERTIFICATE_PASSWORD` | Password for that export                                                                      |
| `ODE_MAC_TEAM_ID`              | Ten-character Apple Developer Team ID from the certificate                                    |
| `ODE_MAC_KEY_BASE64`           | Base64 of the selected App Store Connect private P8 key                                       |
| `ODE_MAC_KEY_ID`               | Key ID for that key                                                                           |
| `ODE_MAC_ISSUER_ID`            | Required for a team API key. Omit for an individual key                                       |

Set the environment **variable** `ODE_MAC_KEY_TYPE` to `team` (the default)
or `individual`. The key type describes the API key, independently of the
publisher's membership type. For an individual key, leave the issuer secret
unset. The script selects Xcode 26 or newer and omits `--issuer`. Confirm
authorization with a rehearsal before enabling release signing. A working
API key still requires a separate Developer ID Application signing identity.

### Rehearse before enabling release signing

1. With the workflow on the default branch, open **Actions → ODE Desktop →
   Run workflow**. Choose the reviewed commit's branch and select the signing
   option. The reviewer opens **Review deployments** and approves only the
   expected environment and revision. This sends the disk image to Apple.
2. The fresh signing runner checks the input checksum and mounted app, then
   signs the CLI and app with hardened runtime and a secure timestamp. It
   rebuilds and signs the DMG, submits only that outer container and requires
   acceptance. It staples the ticket, checks both architectures and signing
   identities, runs Gatekeeper assessments and hashes the final bytes.
3. Download **macos-notarized**. Check the checksum and test the copied app as
   described below. Use a browser download and a clean Mac for first-launch
   testing. Repeat offline with a fresh copy to exercise the stapled ticket.
4. After acceptance testing, set the **repository Actions variable**
   `ODE_MACOS_SIGNING` to `required` before publishing the next release.
   Keep the signing secrets in the environment. No secrets are needed for PRs.

If Apple rejects a submission, use the logged submission ID with
`xcrun notarytool log` on the authorized publisher's Mac. Check the
certificate, Team ID and timestamps. For a timeout check Apple's submission
history before retrying. Fix the problem and rerun from the reviewed revision.
Rehearse again after rotating certificates or API keys.

See [Apple's packaging guidance](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution),
[notarization workflow](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow)
and [GitHub deployment environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments).

## Build and check the installer locally

On a Mac with Xcode command-line tools, install the Desktop and Formplayer build
dependencies described in the [Desktop README](../README.md). From `desktop/`, run

```bash
rustup target add aarch64-apple-darwin x86_64-apple-darwin
pnpm exec tauri build --target universal-apple-darwin --no-bundle
bash scripts/package-macos.sh
```

The packaging script merges the two `ode` CLI binaries before Tauri bundles the
app. It checks both executables in the mounted image, then writes a checksum
alongside the image in `dist-ci/`. To recheck the image without rebuilding, run
`bash scripts/verify-macos-dmg.sh dist-ci/ode-desktop-darwin-universal-VERSION.dmg`
with the matching version checked out.

Before announcing a release, test a fresh download on Intel and Apple silicon.
Copy the app to Applications, launch it, open a sample profile, preview a form
offline and check that the profile survives a restart. Repeat the upgrade from
a previous installer with disposable test data. Record the OS version and chip
for each run. Architecture and signature checks alone do not test startup.
