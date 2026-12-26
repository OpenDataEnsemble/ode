# Cross-version synchronization acceptance

Evidence verification tools and manual acceptance workflow for #1149.
Requires the approved fixture (#1137), candidate artifacts (#1147)
and isolated environments (#1155).

## Compatibility matrix

| Client | Server | Platform |
| --- | --- | --- |
| Formulus 1.4.0 | 1.5 candidate | Android and iPhone |
| Candidate Formulus | 1.4.0 | Android and iPhone |
| Desktop 1.4.1 | 1.5 candidate | Desktop and mobile companion |
| Candidate Desktop | 1.4.0 | Desktop and mobile companion |
| All candidate components | 1.5 candidate | Android and iPhone |

Record exact versions, source commits, artifact checksums, server
digests, fixture revision, device details and tester.

Use disposable environments and synthetic accounts only.
Unavailable artifacts or physical devices must be recorded as blocked.

## Regression tests

From the repository root:

    python3 -m unittest discover -s e2e/sync-compatibility -p 'test_*.py' -v

The default tests are self-contained. Set ODE_OFFLINE_FIXTURE to
the approved offline fixture directory to test with that fixture.

Synthetic regression tests are not release acceptance evidence.

## Acceptance procedure

1. Prepare a clean environment and two independent profiles.
2. Fetch the authored bundle and collect ten observations offline.
3. Verify five observations per profile and distinct identifiers.
4. Cold-restart the application and verify pending work survives.
5. Interrupt attachment transfer, restart and retry twice.
6. Confirm synchronization completes without missing or duplicate data.
7. Pull observations into Desktop.
8. Edit A01 from 1 to 101 and push the change.
9. Pull the change back into the mobile application.
10. Export and independently inspect the resulting observations.
11. Test simultaneous edits and documented conflict handling.
12. Verify profile isolation and supported application features.

Capture actual responses and original stored attachment files.
Never substitute thumbnails or fabricated snapshots.

## Snapshot verification

Capture five independent directories containing sample.json and
originals/ according to the approved fixture format:

- before: initial stored observations.
- desktop: initial Desktop pull.
- edited-desktop: Desktop after edit and push.
- mobile: mobile after the return pull.
- export: independently normalized export results.

Run:

    python3 e2e/sync-compatibility/verify_snapshots.py \
        /path/to/before /path/to/desktop /path/to/edited-desktop \
        /path/to/mobile /path/to/export

The verifier checks ten observations, two profiles, six original
attachments, stable identifiers, authored versions and the intended
edit. It checks revision consistency, not revision ordering.

Retain raw responses and exports. Document the extraction method.
The verifier does not authenticate provenance or parse raw Parquet.

## Additional acceptance checks

Query each profile independently and confirm that neither exposes
the other's records or attachments. Combined snapshots alone do not
prove authorization isolation.

For simultaneous edits, record both original and competing values,
revisions, push/pull responses, conflict warnings and retained
previous versions. A repository-generation mismatch alone does not
establish observation-level conflict handling.

Exercise GPS object answers, required fields, signature gestures,
duration, nested records, Swahili, offline maps and denied permissions.

Unsupported features require a documented maintainer decision.
Do not mark unexecuted checks as passed.

## Evidence register

Create a private register outside the repository:

    umask 077
    mkdir -p "$HOME/ode-compatibility-evidence"
    python3 e2e/sync-compatibility/compatibility_matrix.py \
        --template > "$HOME/ode-compatibility-evidence/register.json"

Validate it with:

    python3 e2e/sync-compatibility/compatibility_matrix.py \
        "$HOME/ode-compatibility-evidence/register.json"

Use not_run, blocked, failed or passed consistently.
Blocked and failed rows require a reason, owner, retest condition
and upgrade-order impact. Every executed check requires evidence.

The validator checks declarations, not evidence authenticity.
It deliberately reports release_acceptance_verified as false.

## Release handoff

Provide reviewed evidence, defects, blockers and upgrade-order
implications for every pairing. Link all-candidate results to
#1157 and the release decision to #1152.

Physical-device execution, actual candidate compatibility,
conflict retention and independent export validation remain required.
Do not close #1149 or authorize a release based on these tools alone.

Keep credentials, tokens and private evidence outside the repository.
