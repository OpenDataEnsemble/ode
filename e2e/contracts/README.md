# Attachment recovery checks

Run the two tests together against a new, empty Synkronus instance. Both write synthetic data. The server test expects an empty manifest and an empty observation table. Never point these tests at a project or a developer database.

## Run on GitHub

CI calls `.github/workflows/e2e-attachments.yml` for relevant changes. For each release candidate and final commit, run the workflow on its branch or tag and check the exact commit in the run summary. The job creates a PostgreSQL service, builds Synkronus from the checkout and starts it with a one-time test administrator. The runner disposes of the database and files at the end.

A failed, empty or skipped suite blocks approval. Link both counts and the workflow run in the candidate checklist. A manual phone test covers different risks and cannot replace either result.

## Run locally

Use a disposable environment with Node 24, pnpm and a fresh Synkronus database. Build the server into a new directory so its attachment storage is also empty. Start only that server on port 18080. Set its initial administrator to `ode_e2e` and supply the same temporary password to the test shell as `ODE_E2E_PASSWORD`. Keep the server isolated from external traffic and do not reuse credentials.

From the repository root, run these commands in order.

```sh
pnpm --dir packages/tokens install --frozen-lockfile
pnpm --dir packages/tokens run build
pnpm --dir formulus install --frozen-lockfile
node --test --test-reporter=tap e2e/contracts/attachments.test.mjs
pnpm --dir formulus exec jest --ci --runInBand --testMatch '**/e2e/attachmentQueue.js'
```

Use a fresh database and storage directory for each run. The tests never reset the server. Stop the disposable instance when the run ends.

## What the results mean

The server test pushes a record, discards the upload acknowledgement and repeats the PUT. It checks duplicate and conflicting uploads, a second client's record and manifest, and the original download's byte count and SHA-256 hash.

The client test runs the Formulus draft promotion and queue code. It uses temporary directories for device files and a local HTTP adapter for the native upload transport. It interrupts the handoff after a successful PUT, reloads the service modules and tries twice more. The queue must drain using HEAD without a second PUT. The other profile's pending file must remain untouched. This simulates a restart at the service boundary. A device test still needs to cover native networking, WebView storage and a full process restart.

To check the failure path in a disposable checkout, change the expected digest or let the interrupted upload return successfully. Confirm that the corresponding test fails and restore the assertion before committing.
