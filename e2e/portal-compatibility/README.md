# Portal and bundle compatibility validation

Use this procedure to validate synthetic project data during
bundle changes and release-candidate acceptance.

## Preconditions

- Record the approved server image digest and client versions.
- Use an isolated, disposable Synkronus test environment.
- Restore approved synthetic project data.
- Record the expected observations and original attachment hashes.
- Provision disposable administrator and field-user accounts.
- Keep credentials and detailed permission findings private.

Never target production environments.

## Portal and CLI acceptance

Verify the embedded Portal version, dashboard, user list,
light and dark themes, and disposable account lifecycle.

Exercise administrator operations and confirm that non-admin
accounts cannot perform privileged actions.

Verify actual server state independently of CLI exit codes.
Consult the documentation and implementation for the tested
server version before deciding how to recover a failed operation.

Never blindly repeat a mutation after an ambiguous response.

## Bundle acceptance

1. Capture the original observation and attachment inventory.
2. Upload a reviewed compatible bundle.
3. Stage an updated bundle without changing the active version.
4. Activate the updated version.
5. Verify records, original attachments and account inventory.
6. Restore the previous bundle.
7. Verify its downloaded contents against the original archive.
8. Capture the final repository state.

Use an independently verified synthetic fixture and approved
custom-app bundle. Repeat the procedure on the actual candidate.

## Offline evidence verification

Run the regression suite from the repository root:

    PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover \
      -s e2e/portal-compatibility -p 'test_*.py' -v

The preservation verifier accepts a synthetic fixture journal
and three JSON snapshots containing repository identity,
generation, observation records, attachment hashes, account
inventory and bundle versions.

Example:

    python3 e2e/portal-compatibility/verify_preservation.py \
      --journal /private/fixture-journal.json \
      --before /private/before.json \
      --updated /private/updated.json \
      --restored /private/restored.json \
      --initial-version 0001 \
      --updated-version 0002

Add --parquet /private/export.parquet to verify exported
observation identities, form versions, profile markers,
attachment references and expected field values. An expected null field
must still have a column; the verifier accounts for Parquet numeric
columns and JSON values exported as text. ZIP exports containing Parquet tables
are also supported. PyArrow is required for this optional check.

The verifier makes no network requests and does not mutate the
repository or server. Its result depends on the integrity of
the supplied evidence.

## Release acceptance boundaries

Record baseline and candidate results separately.

A successful baseline rehearsal does not replace:

- Actual candidate restore verification.
- Physical old-client and candidate-client compatibility.
- Independent profile isolation and synchronization checks.
- Complete Portal and packaged CLI account lifecycle testing.
- Review of outstanding permission or privacy findings.

Record blocked checks and retest ownership explicitly.

Do not commit private snapshots, passwords, authentication
responses, tokens or raw permission findings.
