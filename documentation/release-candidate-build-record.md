# Release candidate build record

Keep one record per candidate in [#1147](https://github.com/OpenDataEnsemble/ode/issues/1147).
Use the [release checklist](../RELEASE.md#release-checklist) to decide when a candidate may be published.
Create a new record for a replacement commit and rerun both attachment suites.

## Source and run evidence

Record the freeze decision, approved commit, tested tree, dev-to-main PR, proposed tag target and any source differences.
Link the full check results, list skipped and advisory checks, and name the publication owner and backup.
If the Portal uses the manual alternative, link its results and record the second reviewer, follow-up owner and deadline.

Record the two attachment suite counts from the job summaries and the exact workflow head SHA.
If both suites ran in the same job, use the same URL and SHA for both entries.
A missing, empty, failed or skipped suite blocks the candidate. Leave an unrun suite absent from the JSON record.
For example, the following is an incomplete record and deliberately fails validation:

```json
{
  "candidate_commit": "0000000000000000000000000000000000000000",
  "server_contract": {
    "head_sha": "0000000000000000000000000000000000000000",
    "run_url": "",
    "conclusion": "skipped",
    "passed_tests": 0
  }
}
```

Check the completed evidence from the repository root:

```sh
python3 scripts/check-candidate-attachment-evidence.py /path/to/evidence.json
```

The checker compares recorded entries. A reviewer must open the linked jobs and confirm the commit, conclusion and nonzero counts against the actual results.
Link both attachment results from #1140, #1146, #1147 and #1152.

## Tester build inventory

Record the approved tag and its resolved commit after publication.
Confirm that GitHub marks it as a prerelease and that the latest stable release did not change.

Copy the table into the candidate record. Use one row per platform, architecture and distribution channel.
List individual signed Android artifacts, Desktop installers, CLI binaries, both server image architectures, SBOMs and checksum files.
Record iOS and macOS TestFlight builds separately. For protected Desktop previews, link the preview run and explain any differences from the tagged candidate.

| App or artifact | Platform and channel | Version / build | Commit | SHA-256 or image digest | Download or approved install route | Tester and install result |
| --- | --- | --- | --- | --- | --- | --- |
| | | | | | | |

Mark gaps as blocked and identify the person who can unblock each row. Keep private invitations, project addresses and credentials out of the public record.
Point testers to the shared tasks and the [beta feedback form](https://github.com/OpenDataEnsemble/ode/issues/new?template=beta.yml).
