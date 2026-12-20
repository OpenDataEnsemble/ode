# ODE Desktop for the Microsoft Store

The [Windows Store workflow](../../.github/workflows/desktop-windows-store.yml) builds an unsigned MSIX bundle for the Store. It uses the existing Tauri app, embedded Formplayer and local tools CLI. The EXE and MSI downloads on GitHub Releases have a separate signing and update path.

## Build and verify

Pull requests that touch the Windows packaging files exercise the workflow. For submission, open [ODE Desktop for Windows](https://github.com/OpenDataEnsemble/ode/actions/workflows/desktop-windows-store.yml) and select **Run workflow** from the reviewed source revision. Check the commit and both architecture jobs before using the result. No Partner Center credentials are needed in GitHub.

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

## Before submitting

- Confirm the publisher can release ODE under [Store policy 10.14](https://learn.microsoft.com/windows/apps/publish/store-policies#1014-account-type). The reservation alone does not establish eligibility.
- Compare the [manifest](../windows/AppxManifest.xml) with **Product management → Product Identity** in Partner Center. Store ID `9NJW9HTGLJHX` identifies the listing. The package family is `OpenDataEnsemble.ODEDesktop_bqwkxt6va8px6`. Keep the application ID and package identity stable for updates.
- Use a higher Desktop release version for each new Store release. The package uses `MAJOR.MINOR.PATCH.0`, leaving the final field to Microsoft. Follow the repository release checklist to keep the Desktop version files in sync.
- Upload the extracted `.msixbundle` under **Packages**. Only Microsoft signs the certified Store download. The workflow never submits to Partner Center or uploads to a public release.
- For the initial pilot, select **Private audience** before publishing. Supply the listing, screenshots with sample data, privacy policy, age rating, test instructions and a disposable test account if sync needs sign-in.

### Capability and testing notes

The desktop app uses `runFullTrust` to run the existing Win32 application at normal user privileges. ODE opens user-selected workspaces, stores observations in SQLite, imports and exports local files, previews forms through WebView2 and synchronises with a configured Synkronus server. The package does not request administrator privileges.

Test the Store-delivered app on clean x64 and ARM64 devices with WebView2. Check first launch as a standard user, offline workspace access, form preview, sync with test data, export, reopening the workspace and an update without data loss. Also test an existing MSI or EXE installation with a backed-up sample workspace. Confirm how profiles and credentials behave before recommending a switch. The MSIX package relies on the system WebView2 runtime and does not run the standalone installer's bootstrapper.
