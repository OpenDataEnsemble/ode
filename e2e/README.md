# ODE end-to-end attachment sync

The [server and Formulus queue tests](contracts/README.md) cover retries and original file integrity. The following design describes the broader coverage we want over time.

## Scope

Three layers, in order of cost and fidelity:

### 1. `synkronus-only` — server contract tests (cheap, always on)

- **Compose:** `postgres` + `synkronus` (see `docker-compose.e2e.yml`,
  profile `synkronus`).
- **Driver:** `synkronus-cli` (`synk`) and raw `curl`/`go test` against a
  live API.
- **What it proves:**
  - Fresh client (no `x-repository-generation`) → 200, adopts server gen.
  - Client with stale gen → 409 `repository_reset_required`.
  - Hard reset wipes `attachment_operations` and on-disk blobs.
  - Manifest returns **latest** op per `attachment_id` only.
  - Split-cursor manifest: attachment ops since `attachment_cursor` are
    never dropped when `observation_cursor` advances independently.
  - HEAD `/api/attachments/{id}` returns 200 after a successful PUT;
    404 before.
- **Runtime budget:** < 2 min on CI.
- **Trigger:** every PR touching `synkronus/**` or `synkronus-cli/**`.

### 2. `headless-client` — Formulus service-layer E2E (medium, always on)

- **Compose:** same as above.
- **Driver:** a Node entry point (`e2e/headless/`) that imports the
  **non-RN-bound** parts of `formulus/src/services/` and
  `formulus/src/api/synkronus/` and runs them against the real Synkronus
  container. RN-specific modules (`react-native-fs`,
  `@react-native-async-storage/async-storage`, WatermelonDB native) are
  replaced with in-memory or `node:fs`-backed test doubles (the same
  doubles used by Jest unit tests).
- **What it proves:**
  - `commitDraftAttachmentsAfterSave` → pending → successful PUT → file
    appears in manifest.
  - `getRepositoryGenerationForRequestOrNull` + handlers: fresh install
    does not produce a "server reset" toast.
  - Server URL switch classification (`ServerSwitchDecision`) triggers
    a wipe warning when a real server URL changes.
  - Idempotent re-upload (HEAD short-circuit) after a simulated crash
    between PUT and `unlink(pending_upload/<id>)`.
  - Sweep of stale draft attachments past TTL.
- **Runtime budget:** < 5 min on CI.
- **Trigger:** every PR touching `formulus/src/**` or `synkronus/**`.

### 3. `full-stack-rn` — Formulus RN on emulator (expensive, nightly / on-label)

- **Compose:** Postgres + Synkronus + Android emulator image
  (`reactivecircus/android-emulator-runner` in CI; locally we
  recommend running Android Studio's AVD and pointing Detox at it).
- **Driver:** [Detox](https://wix.github.io/Detox/) against a debug APK
  of `formulus/` built with the compose-network Synkronus URL baked in
  via `SYNKRONUS_BASE_URL` env at build time.
- **What it proves (delta vs. `headless-client`):**
  - The actual `FormulusMessageHandlers` / Formplayer bridge path —
    form submission from an HTML WebView actually lands an attachment
    and promotes it.
  - `FormulusInterfaceDefinition.getAttachmentUri` resolves against
    `synced/` first, then `pending/`, then `draft/`, for a
    just-captured photo, a queued photo, and a fully-synced photo.
  - Settings screen server-URL switch UX actually shows the
    "local changes will be wiped" warning.
  - Repository-reset recovery path on a device that already has data.
- **Runtime budget:** 15–25 min.
- **Trigger:** nightly `main`, plus `needs-e2e` label on a PR.

The first two layers are required for each release candidate. Device testing covers the native paths separately.

---

## Automated checks

See [Attachment recovery checks](contracts/README.md) for the two required suites, commands, isolation and evidence. The Compose overlay remains a design scaffold. CI uses a disposable PostgreSQL service and a server built directly from the checkout.

## Authoring guidance

- **Prefer layer 1 for any bug that can be reproduced with `curl` +
  `synk`.** It stays green the fastest and pins behavior at the
  public API.
- **Use layer 2 for client-state bugs** (cursors, generation,
  promotion, sweep, URL switch decision). It's still fast and catches
  regressions without a simulator.
- **Only reach for layer 3 when the bug is in the WebView bridge or
  native I/O.** Those tests are expensive; scope them tightly.
- Every regression test should name the symptom, not the
  implementation: `fresh_install_does_not_see_repository_reset_toast`,
  not `getRepositoryGenerationForRequestOrNull_returns_null`.

---
