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
| **Official downloads** | Data stewards and app authors who want a ready-to-run installer |
| **Build from source** | Contributors and early adopters working from the ODE monorepo |

## System requirements

| Platform | Requirements |
|----------|--------------|
| **Windows** | Windows 10 or 11; [WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (usually pre-installed) |
| **macOS** | Recent macOS; Xcode command-line tools for source builds |
| **Linux** | WebKitGTK and related packages per [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) |

## Method 1: Download the application (recommended)

Open [Downloads](/downloads#ode-desktop) and choose your platform.

### Windows

1. Select **Download for Windows**. The official Microsoft Store Web Installer is downloaded directly.
2. Open the downloaded installer. It selects the appropriate x64 or ARM64 package for your PC and installs ODE Desktop.
3. Launch **ODE Desktop** from the Start menu. The Microsoft Store manages updates.

If you have already installed an older standalone installer, back up your workspace and settings before changing distribution channels.

### macOS

1. Select **Download for Mac** when the notarized installer is available. The universal disk image supports both Intel and Apple silicon.
2. Open the disk image and drag **ODE Desktop** into **Applications**.
3. Eject the disk image and launch **ODE Desktop** from **Applications**. macOS may ask you to confirm opening an internet download.

To verify the DMG checksum, save the DMG and its matching `.dmg.sha256` file from the same release into Downloads. In Terminal, replace `VERSION` with the version in the filename and run:

```bash
cd ~/Downloads
shasum -a 256 -c ode-desktop-darwin-universal-VERSION-notarized.dmg.sha256
```

The result should end in `OK`. Stop if the checksum fails. A checksum confirms the file matches the supplied digest; it does not by itself establish the publisher's identity.

If a notarized Mac download is not yet available, older releases remain accessible as alternative downloads, but may trigger Gatekeeper warnings. Do not bypass malware or damaged-app warnings. Contact [ODE support](/docs/community/getting-help) if a download is blocked. Leave security protections enabled.

### Linux and alternative installers

[GitHub Releases](https://github.com/OpenDataEnsemble/ode/releases) provides AppImage, DEB and RPM packages, and older standalone Windows and Mac installers. Choose the appropriate architecture. Standalone Windows installers may trigger SmartScreen warnings, including when newly signed; prefer the Store Web Installer where available.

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

## TestFlight beta testing

Approved macOS beta builds are distributed separately from stable Desktop downloads.

See [Testing with TestFlight](../../community/testflight-testing.md) for eligibility, installation, sample synchronization and feedback procedures.
