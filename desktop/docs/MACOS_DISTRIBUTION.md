# ODE Desktop for macOS

## Direct downloads

Ship one disk image for Intel and Apple silicon from the same source revision.
Use the Tauri target `universal-apple-darwin` with both Rust targets installed.
The release asset prefix is `ode-desktop-darwin-universal-`. Keep the separate
`darwin-amd64` and `darwin-arm64` download links available for older releases
that lack a universal image.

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
