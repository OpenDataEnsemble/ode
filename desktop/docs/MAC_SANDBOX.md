# Mac sandbox preview

This preview runs Data and Workbench in a separate app container. Workbench
uses the active bundle or a local app folder you choose. The preview leaves out
the `ode` CLI and disables local tools and moving a live workspace.
It keeps profile credentials in the existing OS credential store. A new profile
has its own ID, so enter its credentials again. Never put passwords or signing
keys in workspace archives, test logs or pull requests.

## Build on a Mac

Use the normal desktop prerequisites and stage the embedded formplayer as for
the universal build. From `desktop/` on a Mac with Xcode tools installed, run

```sh
pnpm exec tauri build --no-bundle --target universal-apple-darwin
bash scripts/package-macos.sh
bash scripts/preview-macos-sandbox.sh
```

The last script copies the app into a fresh temporary directory, prints the
path, and verifies both architectures, signatures and sandbox entitlements.
It leaves the original app and disk image alone. The copy uses the test bundle
ID `org.opendataensemble.custodian.sandbox`. The default ad-hoc signature is for
packaging checks. For a device test use an appropriate local development
signing identity via `ODE_PREVIEW_IDENTITY` and verify that the app actually
launches sandboxed. Do not publish this test app.

The process checks the signed sandbox entitlement at runtime. A preview missing
that entitlement stops before loading profiles. The sandbox allows outgoing
connections, user-selected files and app-scoped folder bookmarks. The native
layer holds a grant per workspace, renews stale grants, and releases unused
grants after profile changes. Bookmarks stay in the preview's preferences.
Export destinations may need to be selected again after a restart.

## Try a copy of an existing workspace

1. Finish active sync or import jobs. In the original app, use **Profiles → Backup workspace**
   and choose a new ZIP name outside the workspace. Keep the original intact.
2. Quit the original app. Extract the ZIP to a new folder. Check for
   `sqlite/custodian.sqlite3` and `attachments/pending/` if there are pending files.
3. Launch the preview. In **Profiles**, enter a label and use **Browse** to select
   the extracted workspace root. Save. Check records and pending files offline
   before entering server credentials. Never sync the original and the copy to
   the same live server during testing.
4. Quit and reopen. Confirm that access persists. If access is lost, remount
   the original drive or restore its original folder name and choose
   **Choose original folder…**. Cancel and a different folder must leave ODE
   at the recovery screen. A missing or damaged database needs a verified backup.
5. To return to the direct build, quit the preview and launch the original app.
   Edits in a test copy stay there. Keep the copy until any needed changes have
   been accounted for.

## Preview a local app

In Workbench, turn on Developer mode and choose a built app folder containing
`index.html`. ODE remembers a read-only security-scoped bookmark separately
from the workspace. Refresh app copies the selected build to
`bundles/dev-local` in your workspace. Changes to the preview affect your
workspace, so test with disposable observations. Keep the source separate from
the workspace and build it without symbolic links. Put forms and question
types inside the selected directory. The Mac sandbox does not search parent
directories for additional files.

Choose Browse to change the source or reconnect a folder. Switch developer
mode off to return to the downloaded bundle. To run a custom app, review the
source and choose **Allow and run app**. Loading a different app or reloading
the app asks for permission again. Scripted forms have a separate prompt.

## Mac acceptance checks before distribution

Run on an Intel Mac and an Apple silicon Mac with disposable data. Record the
macOS version, CPU, signature type and results. CI verifies packaging and runs
automated recovery tests. It cannot confirm real consent prompts or Keychain access.

- Create an offline observation and a pending attachment. Relaunch, disconnect
  the external volume, cancel recovery, then reconnect. Compare record IDs,
  dirty state and attachment bytes with the original. Repeat for a second profile.
- Confirm that a wrong folder, locked database or incomplete backup cannot
  silently initialize a blank replacement. Retry with the original data available.
- Save, retrieve and clear a test password. Deny Keychain access and verify that
  ODE reports the storage failure without writing the password to the profile.
- Run a test-server sync, import and export using native file pickers. Check
  attachments, a fresh backup and offline access after a second restart.
- Switch to Workbench, download and apply a trusted demo bundle, and restart.
  Verify the profile reopens in Workbench. Confirm the CLI remains unavailable.
- Cancel the local folder picker. Select a valid build, refresh it, restart,
  and check that the app reuses the grant. Verify changes appear in the
  mirror, the source stays intact and the active bundle is unchanged.
- Preview a form offline. In Data → Observations, open a matching record and
  choose **Edit in formplayer**. Finalize a change to the local database and
  verify that the original record ID is preserved and only one row changed.
- Test a form with a scripted validator. Decline script access and confirm the
  form stays closed. Repeat with permission and verify validation works.
- Open **Custom app**. Verify the app only loads after **Allow and run app**.
  Check that it can open a form. Return to the custom app and confirm that
  permission is requested again. Repeat with a different profile.
- Confirm that the direct DMG still launches with its CLI and Workbench.
  Review the final distribution identifier, entitlements, embedded content,
  signing and provisioning separately before TestFlight or App Store submission.
