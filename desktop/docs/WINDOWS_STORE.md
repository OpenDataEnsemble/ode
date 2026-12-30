# ODE Desktop for the Microsoft Store

The [Windows Store workflow](../../.github/workflows/desktop-windows-store.yml) builds an unsigned MSIX bundle for the Store. It uses the existing Tauri app, embedded Formplayer and local tools CLI. The EXE and MSI downloads on GitHub Releases have a separate signing and update path.

## Build a Store update before the next GitHub release

Set `desktop/windows-store-version.txt` to the desired three-part version in a reviewed PR. Run [the Windows Store workflow](https://github.com/OpenDataEnsemble/ode/actions/workflows/desktop-windows-store.yml) on `dev` after all intended fixes have merged. The workflow uses the higher of the Desktop source version and the Windows Store version. For example, source `1.4.0` and Store version `1.4.1` produce `ODEDesktop_1.4.1.0_x64_arm64.msixbundle`. Once the source reaches `1.5.0`, the same setting produces `1.5.0.0`.

Each Windows build and packaging job stages the version in its own checkout. The app, CLI, Synkronus client and MSIX package stay in sync. The workflow leaves the repository, TestFlight version and direct downloads unchanged. Packaging PRs exercise the same version selection. Manual builds outside `dev` and stable releases use the source version.

Before uploading, compare the bundle version with the latest package in Partner Center. Repeating a build keeps the same version. For a new Store update, increase the three-part version and leave the fourth component to Microsoft. Manual runs only create an artifact. Follow the manual submission checklist below to send it for certification.

## Build and verify

Pull requests that touch Windows packaging files exercise the workflow. For a build without submission, open [ODE Desktop for Windows](https://github.com/OpenDataEnsemble/ode/actions/workflows/desktop-windows-store.yml) and select **Run workflow** from the reviewed source revision. Check the commit and both architecture jobs before using the result. No Partner Center credentials are needed in GitHub.

1. The native Windows runners each build `odedesktop.exe` and `ode.exe`. Only the GUI appears in Start. No system-wide CLI alias is registered.
2. The Windows SDK packages x64 and ARM64 separately, then combines them. The scripts check the executable architectures and product versions, unpack the finished bundle and compare the manifests and file hashes with the build inputs.
3. Download and extract **windows-store-unsigned**. Compare `Get-FileHash .\*.msixbundle` with the SHA-256 in the run summary. Keep the source revision with the release record. Never distribute the unsigned output to users.

To repeat the packaging checks from `desktop/`, use PowerShell 7.4 or later on x64 Windows with a current Windows SDK. Supply fresh release directories built from the same commit, as in the workflow. Choose a new output directory for each run.

```powershell
$inputs = @{
    X64Directory = 'src-tauri/target/x86_64-pc-windows-msvc/release'
    Arm64Directory = 'src-tauri/target/aarch64-pc-windows-msvc/release'
    OutputDirectory = 'dist/store'
}
./scripts/package-windows-store.ps1 @inputs
./scripts/test-windows-store.ps1 @inputs
```

## Stable GitHub releases

Publishing a full GitHub release from a commit on `main` builds and checks the Windows bundle. The tag must be `vMAJOR.MINOR.PATCH` and match the Desktop version, for example `v1.4.1` for `1.4.1.0`. Use a version higher than the one in the Store. Draft releases, prereleases, tag pushes, pull requests and manual builds cannot submit updates. The workflow must be present on the default branch and in the tagged revision.

The repository variable `WINDOWS_STORE_PUBLISH_MODE` controls what happens after the bundle passes verification.

| Value       | Result                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------- |
| Unset       | Save the verified artifact in GitHub Actions. No Partner Center requests.                       |
| `Manual`    | Send the update for certification. After approval, select **Publish now** in Partner Center.    |
| `Immediate` | Send the update for certification and ask Microsoft to publish it automatically after approval. |

### One-time setup

1. Complete the first publication in Partner Center. Check the audience, pricing, [privacy policy](https://docs.opendataensemble.org/docs/legal/ode-desktop-privacy-policy), support contacts and reviewer access. Future package updates reuse the published listing and reviewer notes.
2. Follow [Microsoft’s submission API prerequisites](https://learn.microsoft.com/windows/uwp/monetize/create-and-manage-submissions-using-windows-store-services). Associate a Microsoft Entra directory with Partner Center and give a dedicated application the Manager role with access to ODE Desktop. If the account cannot manage Entra applications, leave automation disabled and use the manual upload steps.
3. Create the GitHub environment `microsoft-store`. Restrict deployments to protected release tags. Use required reviewers if approval is needed before sending a build to Microsoft. Set environment secrets `PARTNER_CENTER_TENANT_ID`, `PARTNER_CENTER_CLIENT_ID` and `PARTNER_CENTER_CLIENT_SECRET` using the Entra application’s tenant ID, client ID and secret value. Never enter personal passwords or commit credentials.
4. Set the **repository** variable above to `Manual` for the first automated update. Check the submission under Store ID `9NJW9HTGLJHX`. Switch to `Immediate` only when automatic publication is wanted. Remove the variable to disable submissions.

### Checking an update

The submission job checks the SHA-256 from the packaging job, archives just the bundle and verifies the package family and version against Partner Center. It only replaces a single existing MSIX bundle. An existing draft, an active submission, an unexpected package set, unsupported pricing or a gradual rollout stops the update. The workflow never deletes a submission.

Check the job log for the submission ID and status. A successful commit means Microsoft accepted the update for processing. Follow certification in Partner Center. A new build does not replace a package already in certification. Record the source commit, Actions run and bundle checksum for each submission.

If upload or commit fails, check the submission status before retrying. A new draft may already exist. Follow [Microsoft’s API guidance](https://learn.microsoft.com/windows/uwp/monetize/manage-app-submissions) for API-created submissions. Editing their metadata in Partner Center can prevent further API updates. Resolve the pending submission before rerunning. Never discard another maintainer’s draft.

Run `node --test desktop/scripts/test-windows-store.mjs` from the repository root with Node 24 to test the release rules and simulated Partner Center responses without credentials.

## Manual submission checklist

- Confirm the publisher can release ODE under [Store policy 10.14](https://learn.microsoft.com/windows/apps/publish/store-policies#1014-account-type). The reservation alone does not establish eligibility.
- Compare the [manifest](../windows/AppxManifest.xml) with **Product management → Product Identity** in Partner Center. Store ID `9NJW9HTGLJHX` identifies the listing. The package family is `OpenDataEnsemble.ODEDesktop_bqwkxt6va8px6`. Keep the application ID and package identity stable for updates.
- Use a higher Desktop release version for each new Store release. The package uses `MAJOR.MINOR.PATCH.0`, leaving the final field to Microsoft. Follow the repository release checklist to keep the Desktop version files in sync.
- Upload the extracted `.msixbundle` under **Packages**. Only Microsoft signs the certified Store download. The unsigned bundle stays out of public GitHub Release downloads.
- For the initial pilot, select **Private audience** before publishing. Supply the listing, screenshots with sample data, privacy policy, age rating, test instructions and a disposable test account if sync needs sign-in.

### Capability and testing notes

The desktop app uses `runFullTrust` to run the existing Win32 application at normal user privileges. ODE opens user-selected workspaces, stores observations in SQLite, imports and exports local files, previews forms through WebView2 and synchronises with a configured Synkronus server. The package does not request administrator privileges.

Test the Store-delivered app on clean x64 and ARM64 devices with WebView2. Check first launch as a standard user, offline workspace access, form preview, sync with test data, export, reopening the workspace and an update without data loss. Also test an existing MSI or EXE installation with a backed-up sample workspace. Confirm how profiles and credentials behave before recommending a switch. The MSIX package relies on the system WebView2 runtime and does not run the standalone installer's bootstrapper.
