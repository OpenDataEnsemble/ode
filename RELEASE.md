# Release Process

This document describes how to create **pre-releases** and **full releases** for the ODE monorepo, aligning all artefacts:

- Synkronus Docker images
- Synkronus CLI binaries
- Formulus Android APK

All releases use **semantic versioning**.

---

## Quick Summary

We use **SemVer** with a `v` prefix for git tags:

- Stable: `v1.2.0`
- Pre-release: `v1.2.0-rc.1`, `v1.2.0-alpha.2`, etc.

Avoid tags like `v.1.2.0` (extra dot after `v`), which are not semver-style and may confuse tooling.

### Pre‑release (e.g. `v1.2.0-rc.1`)

1. Ensure the desired code is merged to `main`.
2. Create and push the tag from the repo root:
   ```bash
   git checkout main
   git pull
   git tag v1.2.0-rc.1
   git push origin v1.2.0-rc.1
   ```
3. In GitHub, create a **new release**:
   - Tag: `v1.2.0-rc.1`
   - Mark as **pre-release**
   - Publish
4. GitHub Actions will:
   - Build and publish **Synkronus Docker** image(s) for that tag
   - Build **Synkronus CLI** binaries and attach them to the release
   - Build **Formulus Android** signed APK and attach it to the release
5. Use this GitHub pre-release for staging/QA and early adopters.

### Full Release (e.g. `v1.2.0`)

1. Ensure `main` has the final code (including all fixes from pre-releases).
2. Create and push the final tag:
   ```bash
   git checkout main
   git pull
   git tag v1.2.0
   git push origin v1.2.0
   ```
3. In GitHub, create a **new release**:
   - Tag: `v1.2.0`
   - Do **not** mark as pre-release
   - Add release notes
   - Publish
4. GitHub Actions will:
   - Build and publish **Synkronus Docker** images tagged `v1.2.0` (and additional tags like `v1.2`, `latest` as configured)
   - Build **Synkronus CLI** binaries and attach them to the release
   - Build **Formulus Android** signed APK and attach it to the release
5. Use this GitHub release as the **single source of truth** for production.

---

## Detailed Release Model

The ODE monorepo contains multiple artefacts that must stay in sync:

- **Synkronus** backend Docker image
- **Synkronus CLI** (multi-platform binaries and GHCR image `ghcr.io/opendataensemble/synkronus-cli`)
- **Formulus** React Native Android app (signed APK)

All share the same **semantic version tag**:

- Stable releases: `vX.Y.Z` (e.g. `v1.2.0`)
- Pre-releases: `vX.Y.Z-rc.1`, `vX.Y.Z-beta.1`, etc.

These tags are used consistently by the GitHub Actions workflows to:

- Build and tag Docker images in GHCR (Synkronus server and CLI)
- Attach CLI binaries to GitHub Releases
- Attach signed Android APKs to GitHub Releases


## Pre‑release Flow

Use a pre-release when you want a candidate build that includes **all artefacts**, but is not yet considered final.

### 1. Prepare `main`

- Ensure all features and fixes intended for the pre-release are merged to `main`.
- Run tests locally or via CI as needed.

### 2. Create and push a pre‑release tag

From the repo root (`ODE`):

```bash
git checkout main
git pull
git tag v1.2.0-rc.1
git push origin v1.2.0-rc.1
```

Use semantic versioning with a pre-release suffix (e.g. `v1.2.0-rc.1`, `v1.2.0-beta.1`).

### 3. Create a GitHub pre‑release

1. Go to **GitHub → Releases → Draft a new release**
2. Select the tag (e.g. `v1.2.0-rc.1`)
3. Title: `v1.2.0-rc.1`
4. Check **“This is a pre-release”**
5. Add any notes and click **Publish release**

### 4. What CI does on a pre‑release

When the release is published, the following workflows are triggered by the `release: published` event:

- **Synkronus Docker (`synkronus-docker.yml`)**
  - Builds Docker images for the Synkronus backend
  - Tags images using the release tag (e.g. `v1.2.0-rc.1`)
  - Publishes them to **GitHub Container Registry (GHCR)** under `ghcr.io/opendataensemble/synkronus`

- **Synkronus CLI (`synkronus-cli.yml`)**
  - Builds CLI binaries for:
    - Linux, Windows, macOS
    - amd64 and arm64
  - Attaches all binaries to the GitHub Release as assets

- **Formulus Android (`formulus-android.yml`)**
  - Uses the configured keystore (via GitHub secrets) to build a signed **universal release APK** and **AAB**
  - Attaches the universal APK (direct installs / Obtainium) and AAB to the GitHub Release as assets

### 5. Usage of a pre‑release

- The pre-release is ideal for staging environments, QA, and early adopters.
- All artefacts for that version are discoverable on a single GitHub Release page.
- Docker users can pull using the semver pre-release tag (e.g. `v1.2.0-rc.1`).


## Full Release Flow

Use a full release when you are ready to make a **stable** version available for general use.

### 1. Prepare `main`

- Ensure all required changes (including any fixes discovered during pre-release testing) are merged into `main`.
- Confirm that CI is green on `main`.

### 2. Create and push a final tag

From the repo root:

```bash
git checkout main
git pull
git tag v1.2.0
git push origin v1.2.0
```

Use a clean semver tag without pre-release suffix (e.g. `v1.2.0`).

### 3. Create a GitHub Release

1. Go to **GitHub → Releases → Draft a new release**
2. Select tag `v1.2.0`
3. Title: `v1.2.0`
4. Do **not** mark as pre-release
5. Add detailed release notes (changes, breaking changes, upgrade notes)
6. Publish

### 4. What CI does on a full release

Triggered by the `release: published` event:

- **Synkronus Docker (`synkronus-docker.yml`)**
  - Builds Docker images for Synkronus
  - Tags may include:
    - `v1.2.0`
    - `v1.2`
    - `latest` (depending on current configuration)
  - Publishes images to GHCR

- **Synkronus CLI (`synkronus-cli.yml`)**
  - Builds all CLI binaries (Linux/Windows/macOS, amd64/arm64)
  - Attaches them to the `v1.2.0` GitHub Release
  - Starts the [Homebrew update](.github/CICD.md#synkronus-cli-homebrew-update), which opens a pull request in [homebrew-tap](https://github.com/OpenDataEnsemble/homebrew-tap). Review and merge it, then check `brew upgrade synk`.

- **Formulus Android (`formulus-android.yml`)**
  - Builds a signed **universal release APK** and **AAB**
  - Attaches them to the `v1.2.0` GitHub Release

- **ODE Desktop for macOS** ([TestFlight workflow](.github/workflows/desktop-testflight.yml))
  - Before tagging, merge the workflow into `main`, align all Desktop version files and check [TestFlight deployment access](desktop/docs/TESTFLIGHT.md#configure-the-publisher-environment).
  - Publishing a stable release starts a TestFlight upload of the exact tagged commit on `main`. Check the environment approval and Apple processing status. Public Mac App Store submission is a separate step.

- **ODE Desktop for Windows** ([Store workflow](.github/workflows/desktop-windows-store.yml))
  - Use a stable tag from `main` matching the Desktop version. The Store job verifies the x64 and ARM64 bundle and keeps it out of public release downloads.
  - Check [Windows Store release settings](desktop/docs/WINDOWS_STORE.md#stable-github-releases) before publishing. With submission enabled, publishing a GitHub release starts a Store update after package verification. Microsoft handles certification and the selected publication mode.

### 5. Usage of a full release

- This GitHub Release is the **single source of truth** for:
  - Docker image versions
  - CLI downloads
  - Android universal APK distribution
- F-Droid continues to build per-ABI Formulus APKs from the same source tag using its own metadata/build properties.
- Production deployments should generally use the stable semver tag (`v1.2.0`) or the corresponding major/minor tags (`v1.2`), not `latest`, unless documented otherwise.


## Which image tags change?

The [Synkronus and Portal workflow](.github/workflows/synkronus-docker.yml) and [CLI image workflow](.github/workflows/synkronus-cli-docker.yml) use separate path filters on branch pushes. Each publishes the following tags for its own image after a successful build.

| Event | Image tags updated | What to expect |
| --- | --- | --- |
| Matching push to `dev` | `dev`, `sha-<short commit>` | Integration builds for testers |
| Matching push to `main` | `main`, `sha-<short commit>` | Both release aliases stay where they were |
| Publish a GitHub prerelease for `v1.5.0-rc.1` | `v1.5.0-rc.1`, `latest-pre-release` | The stable tags stay where they were |
| Publish a stable GitHub Release for `v1.5.0` | `v1.5.0`, `v1.5`, `v1`, `latest` | Operators following `latest` can receive the new version |

Pushing a Git tag alone does not publish these release images. Check the prerelease setting before publishing. Record the exact image digest for testing and recovery. The [docs workflow](.github/workflows/docs.yml) deploys on matching pushes to `main`, independently of a release.

## Release checklist

Copy the table into the tracking issue for each release. Keep the names, dates, decisions and links there. Duplicate rows for separate platforms or builds. Use pass, fail or blocked for each result. Test the same commit you intend to publish.

| Check | Owner | Reviewer | Commit or build | Evidence | Result | Next action |
| --- | --- | --- | --- | --- | --- | --- |
| Scope, freeze and staffing | | | | | | |
| Source and native versions | | | | | | |
| Automated checks | | | | | | |
| Upgrade and field test | | | | | | |
| Backup, restore and rollback | | | | | | |
| Active testing and decision | | | | | | |
| Publication and distribution | | | | | | |
| Launch, 24 hours, 72 hours and one week | | | | | | |

1. Agree on scope, supported systems, freeze time, device testers, publisher and backup. After the freeze allow only reviewed blocker fixes, essential tests, packaging corrections and release documentation.
2. Compare the tested `dev` tree with `main`. Review every difference and record the final commit. Check the highest Android and iOS build numbers already distributed before allocating new ones. Publishing even a prerelease starts the [signed Android build](.github/workflows/formulus-android.yml). Success also starts [preparation of the next native build code](.github/workflows/prepare-next-formulus-build-code.yml). Review the resulting pull request before the next build.
3. Before each publication, verify Formplayer and both attachment suites on the exact candidate. Require nonzero passing test counts for the server contract and Formulus upload recovery. A skipped, missing or failed suite blocks publication. Run full checks explicitly when path filters skip work.
4. Test physical Android and iOS devices, packaged Desktop, Portal and CLI. Upgrade with offline changes and drafts in two profiles. Check both directions with the previous supported versions. Follow ten observations through interrupted sync, Desktop edits, export and recovery. Compare IDs, revisions and original file hashes.
5. Restore a backup on a separate server. Record known-good digests, recovery contacts and who can pause writes or distribution. Rehearse rollback with compatible data and protect unsynced changes. Never point an older server at a changed database without checking compatibility.
6. Require 72 hours of active testing after the last material change. Record open risks and two maintainers' decisions. Hold for data loss, missing evidence or unresolved critical or high severity regressions. For example, if an upload retry changes a hash, preserve the sample, link the fix, prepare a new candidate and rerun the checks and testing window before reconsidering.
7. Verify the public docs, privacy links, store screenshots and signed downloads. Record each store, beta and direct download separately. Warn operators following moving tags before publication.
8. At launch, 24 hours, 72 hours and one week, check installs, crashes, sign-in, sync and pending uploads. Record incidents and owners. Merge release corrections back into `dev`.

Use the [candidate build record](documentation/release-candidate-build-record.md) to collect the exact build list and check the recorded attachment results.
