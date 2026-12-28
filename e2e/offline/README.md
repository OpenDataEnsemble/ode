# Follow ten observations through a release test

Use only a disposable project. Ask the test server owner for two isolated workspaces, A and B, and separate test credentials. Create both profiles on the Android phone and iPhone. Verify each endpoint before going offline. Start with zero records in each workspace. Never clear a tester's personal profile to make space.

## Prepare the run

1. From the repository root, run `node e2e/offline/check.mjs` with Node 24. This checks the included sample and six files. It does not connect to a server.
2. Use a test form with a text key, site name, number, optional GPS, photo, audio and signature. Record a run ID, build numbers, server digest, app bundle and form version. Download the bundle into both profiles on both phones.
3. Follow [sample.json](sample.json) offline. The two profiles deliberately share site names. Use the key and device in each row. A01 and B01 have synthetic coordinates. Rows 02, 03 and 04 use an image, a short tone and a test mark. Row 05 has no attachment. Each phone collects five records in total.
4. Use the supplied files where import is available. For capture-only widgets, photograph the sample, record the tone or draw a wave. Use simulated coordinates or manual entry. Keep real names, voices, signatures and locations out of the test. Mark unsupported steps blocked.

## Record the baseline once

In a private run directory, make a copy of the sample called `before/sample.json`. Keep each stable key. Add the actual observation `id`, `revision` and `formVersion` to each row. Record IDs when the device creates them. If a revision is only available on first sync, record it at that point. Never assume a later run has the same IDs.

For each attachment add `reference` inside `original` using the exact stored identifier. Copy the first stored original to `before/originals` with a short local name such as A02.jpg. Record that filename, byte count and lowercase SHA-256 digest. Some devices re-encode images, so compare against the stored bytes before transfer. Exclude thumbnails and previews. If the original cannot be inspected, mark integrity unverified.

## Exercise and compare

- Leave A05 as a draft. Stop the app, reopen offline and switch to B. Check A05 is hidden. Return to A and finish the same draft. Count it once.
- Interrupt A03 during upload. Restart Formulus, reconnect and retry twice. Check the pending queue drains. Verify five records and three original files per workspace, with no duplicates.
- Pull into Desktop and make a separate snapshot named `desktop` from the actual results. Run `node e2e/offline/check.mjs before desktop` from the repository root with paths to the two snapshots. The tool checks the recorded fields and hashes the files on disk. It does not extract data from the apps.
- In Desktop change only A01's value from 1 to 101. Record the new revision and verify it advanced. Make an expected copy of the baseline with just those two changes. Sync to both phones. Check B01 still has 11. Compare the expected copy separately with the returned mobile, export and restored snapshots. Open the export in an analysis tool and compare the row count and IDs too.
- For a reset, retain failures privately and confirm no unsynced work remains. Have the server owner retire only the disposable run. Start a new run in empty workspaces and generate a fresh ID mapping. Leave the source and any real profiles intact.

## Results

Copy this table into the E2E test report. Include the run ID and build details. Use pass, fail or blocked. A second tester should repeat the exercise independently.

| Step | Expected | Actual | Result | Evidence and retest owner |
| --- | --- | --- | --- | --- |
| Start | Both projects empty | | | |
| Offline restart | A05 recoverable only in A | | | |
| Retry | A03 once, queue empty | | | |
| Desktop | Ten IDs, six intact originals | | | |
| Mobile | Only A01 and its revision changed | | | |
| Export | Ten matching rows and references | | | |
| Restore | Same IDs, revisions and original hashes | | | |

Stop on a missing file, duplicate ID, silent overwrite or cross-profile access. Share only redacted evidence. Link the results from #1137 and #1157.
