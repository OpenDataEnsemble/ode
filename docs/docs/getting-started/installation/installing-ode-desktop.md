---
sidebar_position: 3
---

# Installing ODE Desktop

Complete guide for installing **ODE Desktop** on Windows, macOS, and Linux.

## Overview

ODE Desktop is a native desktop application (Tauri) for:

- **Data management** — inspect, edit, import, and sync observations with Synkronus
- **Forms / app workbench** — download app bundles, preview forms, and test custom apps

Choose the installation method that fits your role:

| Method | Best for |
|--------|----------|
| **GitHub Release** | Data stewards and app authors who want a ready-to-run installer |
| **Build from source** | Contributors and early adopters working from the ODE monorepo |

## System requirements

| Platform | Requirements |
|----------|--------------|
| **Windows** | Windows 10 or 11; [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (usually pre-installed) |
| **macOS** | Recent macOS; Xcode command-line tools for source builds |
| **Linux** | WebKitGTK and related packages per [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) |

## Method 1: GitHub Releases (recommended)

1. Open [Downloads](/downloads) to download the installer matched to your platform, or open [OpenDataEnsemble/ode releases](https://github.com/OpenDataEnsemble/ode/releases).
2. Select the latest stable release.
3. Download the artifact for your platform:

   | Platform | Typical artifact |
   |----------|------------------|
   | Windows | `.msi` installer |
   | macOS | Universal `.dmg` for Intel and Apple silicon |
   | Linux | AppImage, `.deb`, or similar |

4. On macOS, follow the steps below. On Windows or Linux, run the installer or extract the bundle and launch **ODE Desktop**.

### Installing on a Mac

1. Choose **macOS — Universal**. Older releases may have separate downloads. In **Apple menu → About This Mac**, choose the Apple silicon download for a Mac with an Apple chip or the Intel download for an Intel processor.
2. Open the disk image and drag **ODE Desktop** into **Applications**.
3. Eject the disk image and launch **ODE Desktop** from **Applications**.

To check a universal download, save the DMG and its matching `.dmg.sha256` file from the same GitHub release into Downloads. In Terminal, replace `VERSION` with the version in the filename and run

```bash
cd ~/Downloads
shasum -a 256 -c ode-desktop-darwin-universal-VERSION.dmg.sha256
```

The result should end in `OK`. Stop if the checksum fails. A matching checksum verifies the file against the supplied digest. It does not establish the publisher's identity.

### If macOS blocks the app

Ad-hoc builds can trigger an alert that Apple could not verify the app. Only if you trust the source and have verified the download, try opening the app once, then use **System Settings → Privacy & Security → Open Anyway** for ODE Desktop. On a managed Mac, contact your IT team if that option is unavailable.

If macOS reports damage or malware, stop and contact [ODE support](/docs/community/getting-help). Leave Gatekeeper enabled. See [Apple's guidance for opening downloaded apps](https://support.apple.com/102445).

:::note Installer script

A curl-style installer script (`scripts/install-ode-desktop.sh`) exists in the monorepo as a placeholder for future one-line installs. Until it is wired to release asset URLs, use GitHub Releases directly.

:::

## Method 2: Build from source

For development or when no pre-built artifact is available for your platform:

### Prerequisites

- **Node.js** 20+ and **pnpm** 10+
- **Rust** toolchain ([rustup](https://rustup.rs/))
- Platform build tools (see [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/))

### Build steps

```bash
git clone https://github.com/OpenDataEnsemble/ode.git
cd ode/desktop
pnpm install
pnpm tauri build
```

`pnpm tauri build` runs the full pipeline: Formplayer assets are prepared, the frontend is built, and Tauri packages the native app. Installers or bundles appear under `desktop/src-tauri/target/release/bundle/`.

### Development run

To run with hot reload during development:

```bash
cd ode/desktop
pnpm install
pnpm tauri dev
```

:::warning Use the Tauri window

`pnpm tauri dev` opens the **Tauri desktop window**. Do not use a regular browser at `http://localhost:1420` — IPC commands such as `invoke` only work inside the Tauri shell.

:::

## First launch

1. Open **ODE Desktop**.
2. Switch to **Data management** mode (if not already selected).
3. On **Profiles**, add or select a profile with your Synkronus server URL.
4. **Authenticate** with your Synkronus credentials.
5. On **Sync**, run **Pull** to download observations, or **Download & apply** an app bundle from **Workbench → Bundles**.

## Next steps

- [ODE Desktop user guide](/docs/using/ode-desktop/) — screen-by-screen usage
- [ODE Desktop reference](/docs/reference/ode-desktop) — architecture and workspace layout
- [ODE Desktop developer mode](/docs/guides/ode-desktop-developer-mode) — test a local custom app build
- [ODE Desktop development](/docs/development/ode-desktop-development) — contributor setup

## Troubleshooting

| Issue | Suggestion |
|-------|------------|
| App won't start on Linux | Install WebKitGTK and dependencies from Tauri docs |
| WebView2 missing on Windows | Install the [WebView2 runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) |
| Build fails on `pnpm tauri build` | Ensure Rust and platform prerequisites are installed; run `pnpm build:formplayer` first if Formplayer assets are missing |
| Sync authentication fails | Verify server URL and credentials on **Profiles**; check server reachability on **Sync** |

For more help, see [Getting Help](/docs/community/getting-help) or the [forum](https://forum.opendataensemble.org).
