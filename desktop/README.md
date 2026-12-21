# ODE Desktop

**ODE Desktop** is the Open Data Ensemble **desktop application** (Tauri + React + Rust). It provides two modes:

| Mode                      | Purpose                                                                                                                                 |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Data management**       | Pull, inspect, correct, and sync **observations**; import/export; conflicts and local workspace state.                                  |
| **Forms / app workbench** | Develop and test **app bundles**, embedded **formplayer**, and **custom apps** — aligned with Formulus and the shared WebView contract. |

The internal Rust crate may still be named `custodian`; user-facing strings use **ODE Desktop**.

## Who it is for

- **Field and data staff** managing observations and sync (Data management).
- **Analysts** exporting local Parquet from Data → **Export** for offline analysis (R, Python, etc.).
- **Form and app authors** testing bundles and custom apps against Synkronus before mobile deploy (Workbench).

Relationship to other ODE components: **Synkronus** (API), **Formulus** + **formplayer** (runtime parity), **Portal** and **CLI** (same public API — no privileged desktop channel). Long-form prose here is intended to be **copy-friendly** for [opendataensemble.org](https://opendataensemble.org/) documentation; keep user-facing sections free of repo-only trivia (put contributor notes under **Development**).

## Data management — Export

From **Data → Export**, ODE Desktop writes analyst-oriented Parquet from the **active profile’s local workspace** (not from Synkronus over the network):

1. Choose a destination parent folder (last location is remembered for the session, like Import).
2. Desktop creates a leaf folder named **`YYYYMMDD`** under that parent (overwrite confirmation if it already exists).
3. One **`<form_type>.parquet`** per form type, plus **`export_manifest.json`**, and **`snippets/`** load scripts (R, Python, Stata, Julia).
4. Optional **Include pending observations** (local rows not yet synced).
5. Optional **Include attachments** — copies referenced files into `attachments/` under the export folder. Observation data stores attachment **basenames**; prefix them with the workspace attachments path shown on Profiles / Export (or the export `attachments/` path when copied) to open files on disk.

The Export page also shows copyable load snippets with variables named after each form type. Transforms and study-specific ETL stay **outside** Desktop. For a full **server** dump as a ZIP, use Portal or `synk data export`.

## Install

CI publishes Desktop installers on [GitHub Releases](https://github.com/OpenDataEnsemble/ode/releases). For the universal Mac disk image, see [macOS distribution](docs/MACOS_DISTRIBUTION.md). For the Windows Store bundle, see [Microsoft Store packaging](docs/WINDOWS_STORE.md).

**Prerequisites**

- **Windows**: WebView2 (usually present on current Windows 10/11).
- **Linux**: WebKitGTK and related packages as required by [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).
- **macOS**: Xcode command-line tools for development builds.

A placeholder **curl-style** installer script is at `scripts/install-ode-desktop.sh` (to be wired to real release asset URLs). For early testing, run from source (below).

## Quick start (development)

```bash
cd desktop
pnpm install
pnpm tauri dev
```

`pnpm tauri dev` starts the Vite dev server and opens the **Tauri desktop window** (required for the Rust backend). Do not open `http://localhost:1420` in a regular browser — IPC commands such as `invoke` are only available inside the Tauri shell.

## Scripts

| Script                              | Purpose                                                                                                                                                        |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                          | Vite dev server (frontend).                                                                                                                                    |
| `pnpm build`                        | Typecheck + Vite production build.                                                                                                                             |
| `pnpm build:formplayer`             | Build `../formulus-formplayer` and copy output into `public/formplayer_dist/`.                                                                                 |
| `pnpm build:tauri`                  | Prepare Formplayer assets (`build:formplayer`) and then run the desktop frontend build.                                                                        |
| `pnpm tauri build`                  | Full desktop bundle; automatically runs `pnpm build:tauri` first, so the packaged app includes `formplayer_dist`.                                              |
| `pnpm lint` / `pnpm lint:fix`       | ESLint.                                                                                                                                                        |
| `pnpm format` / `pnpm format:check` | Prettier.                                                                                                                                                      |
| `pnpm test`                         | Vitest (unit / component tests).                                                                                                                               |
| `pnpm typecheck`                    | `tsc --noEmit`.                                                                                                                                                |
| `pnpm codegen:synk-client`          | Regenerate TypeScript client from Synkronus OpenAPI.                                                                                                           |
| `pnpm copy:formplayer`              | Copy `../formulus-formplayer/build/` → `public/formplayer_dist/`. Prefer from `formulus-formplayer/`: `pnpm run build:copy` (build + Formulus + desktop copy). |

### Rust (backend)

```bash
cd src-tauri
cargo test
cargo fmt
cargo clippy
```

## OpenAPI client

Configuration is in `openapi.client.config.json` (paths relative to `desktop/`):

- Default spec: `../synkronus/openapi/synkronus.yaml`
- Output: `src/generated/synkronus-client`

Override at generation time:

- `OPENAPI_SPEC_RELATIVE_PATH`
- `OPENAPI_OUTPUT_RELATIVE_PATH`

CI regenerates the client and **fails** if the repo does not match (`ode-desktop` workflow).

## Developer mode (Workbench)

For **custom app authors** testing locally before publishing a bundle:

1. Workbench → enable **Developer mode** in the top bar → pick a folder that contains **`index.html`** (e.g. your `dist/` output).
2. Optional: add **`forms/`** next to `index.html` for **Form preview**.
3. Use **Refresh app** after each build.

Mirrored files live under **`bundles/dev-local/`** in the active profile workspace. See [docs/UI_FEEDBACK.md](docs/UI_FEEDBACK.md) and [CHANGELOG.md](CHANGELOG.md).

User guide: [ODE Desktop developer mode](https://docs.opendataensemble.org/docs/guides/ode-desktop-developer-mode). Agent reference: [AGENTS.md](AGENTS.md).

## Architecture pointers

- **Bridge contract**: [`formulus/src/webview/FormulusInterfaceDefinition.ts`](../formulus/src/webview/FormulusInterfaceDefinition.ts) — source of truth for `formulusAPI` / postMessage. After changes, run **`sync-interface`** in `formulus-formplayer` and mirror behavior in the desktop WebView host.
- **Dev mirror paths**: `bundles/dev-local/app/`, `bundles/dev-local/forms/` when developer mode is on; `bundles/active/` otherwise (see [AGENTS.md](AGENTS.md)).
- **Form preview host** (Workbench → Form preview): `public/formulus-injection.js` + iframe shim; parent handles `postMessage` in **`src/lib/formPreviewBridge.ts`** (explicit matrix per `FormulusInjectionScript` request `type`; device APIs including camera, audio, and video are stubbed in preview; observations + URIs use Tauri where applicable). **`persistObservation`** writes headlessly to the workspace DB (no finalize dialog) — used by custom apps for orchestrated writes such as inclusion decisions. Nested **sub-observation** flows (`openFormplayer` + `options.subObservationMode`) open a stacked Form preview iframe and resolve the parent promise with `FormCompletionResult` without persisting the child as a top-level observation. `skipFinalize` and `skipDraftSelection` from `openFormplayer` options are forwarded into nested `FormInitData` when supported. Child sessions validate their own schema on Done (`skipFinalize` only omits the Finalize page); see [Custom Extensions — nested sessions](https://docs.opendataensemble.org/docs/guides/custom-extensions#nested-sessions-and-custom-validators).
- **Bundle extensions**: merge rules for `forms/ext.json` and `forms/{form}/ext.json` follow Formulus `ExtensionService`; see `src/lib/bundleResolution.ts`.
- **Embedded formplayer**: production build copied into `public/formplayer_dist/`; load in a WebView with the same **`FormInitData`** expectations as mobile (see `src/lib/formplayerHost.ts` for placeholder types).

## Application icon (Linux)

Bundled icons live under `src-tauri/icons/` and are referenced from `src-tauri/tauri.conf.json` **`bundle.icon`**. Misplaced **iOS-style** asset folders are not used for Tauri Linux bundles and have been removed to avoid confusion. For deb/AppImage installs, verify the packaged **`.desktop`** file **`Icon=`** entry resolves on Ubuntu/GNOME (dash, dock, Alt+Tab).

## Contributing

Conventional Commits; run `pnpm lint`, `pnpm format:check`, and `pnpm test` before pushing. PRs touching `desktop/**` trigger the **ODE Desktop** GitHub Actions workflow (see `.github/CICD.md`).
