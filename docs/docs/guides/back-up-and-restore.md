---
sidebar_position: 15
---

# Back up and restore the server

A usable backup pairs the PostgreSQL database with the files under `/app/data`. These include the active app bundle, its version history and observation attachments. Keep a protected copy of the Compose file, secrets, proxy settings and image versions separately.

Run the commands in Bash from the deployment directory. Check `docker compose config` privately before starting. Confirm the database name and role in `DB_CONNECTION` and the mount target on the `synkronus` service.

| Deployment | Database service | PostgreSQL volume | Volume at `/app/data` |
|---|---|---|---|
| [Compose example](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/docker-compose.example.yml) | `postgres` | `postgres-data` | `synkronus_data` |
| [Quickstart](https://github.com/OpenDataEnsemble/synkronus-quickstart/blob/HEAD/docker-compose.yml) | `db` | `pgdata` | `appdata` |

If only a bundle subdirectory is mounted, stop here. Locate and preserve any files in the existing container before recreating it. A one-off container can only see the mounted data.

## Verify a clean installation

Follow the [Quickstart README](https://github.com/OpenDataEnsemble/synkronus-quickstart/blob/HEAD/README.md)
and review the installer and database initialization instructions.

Use synthetic data in an isolated environment. Record the Quickstart
revision, runtime, Compose provider and release image digest.

For same-host rehearsals, use distinct container names, networks,
persistent volumes and loopback ports.

| Check | Expected result |
|---|---|
| Initial installation | Configuration and credentials are generated. |
| Database startup | PostgreSQL is ready before Synkronus starts. |
| Database role | The database and role match the connection settings. |
| Health endpoint | The selected release responds successfully. |
| Administrator login | Authentication and protected API access succeed. |
| Installer rerun | Existing configuration and credentials remain valid. |
| Printed guidance | Instructions match the actual deployment. |
| Persistent storage | PostgreSQL and the complete application data directory are mounted. |

Record pass, fail or not tested for every check. A rejected installer
rerun is acceptable when it protects an existing configuration.

Report setup findings against the
[existing Quickstart issue](https://github.com/OpenDataEnsemble/synkronus-quickstart/issues/2).
Keep credentials, tokens and private configuration out of public reports.

## Record the recovery baseline

For a recovery rehearsal, prepare synthetic observations with
known attachment references and multiple application bundle versions.
Activate one bundle explicitly.

While writes are paused, record:

- Observation identifiers, totals and attachment references.
- Repository generation and synchronization version.
- Attachment manifest entries and expected file sizes.
- SHA-256 hashes of original and processed attachments, where both exist.
- Active bundle version, version history and stored bundle archives.
- Persistent file inventory under `/app/data`.
- Database account counts by role.
- Release image digest, volume mappings and required configuration.

When image processing is enabled, originals may be stored under
`/app/data/attachments_uncompressed`. Include this directory when
present by preserving the complete `/app/data` volume.

Generate SHA-256 checksums for both backup archives and retain them
with the matching backup pair. Verify these checksums before restoration.
Checksums detect accidental corruption but do not authenticate an
untrusted backup.

## Back up during a maintenance window

Pause other writers and keep PostgreSQL running. Set these variables for both backup and restore. Use `db_service=db` for Quickstart.

```bash
db_service=postgres
db_user=synkronus_user
db_name=synkronus
```

The one-off container uses the service's own volume mounts. This avoids guessing the project prefix or copying live PostgreSQL files.

```bash
(
  set -eu
  umask 077
  backup="$PWD/backup-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir "$backup"
  docker compose stop synkronus
  trap 'docker compose start synkronus' EXIT
  docker compose exec -T "$db_service" pg_dump -U "$db_user" -d "$db_name" -Fc > "$backup/database.dump"
  docker compose run --rm --no-deps -T --entrypoint tar synkronus -C /app/data -czf - . > "$backup/data.tar.gz"
  docker compose exec -T "$db_service" pg_restore --list < "$backup/database.dump" > /dev/null
  tar -tzf "$backup/data.tar.gz"
  echo "Backup saved in $backup"
)
```

Confirm Synkronus restarted and the listing includes the expected bundle and attachment files. Discard incomplete backups. Encrypt the pair and copy it off the host. Listing the archives checks readability. Test recovery on a separate host before relying on them.

## Restore on a clean host

Use the same deployment configuration and image versions on an isolated host. Keep client traffic blocked. Start only the database service and wait for PostgreSQL to be ready. For the Compose example, [create the role and empty database](/docs/guides/deployment) first. Quickstart initializes both on a fresh volume. Keep Synkronus stopped and use a fresh data volume to avoid mixing files from different backups.

Set the variables above and point `backup` to the matching pair.

```bash
backup=/path/to/backup-directory
docker compose up -d "$db_service"
```

Restore only into an isolated destination. Verify that its database
contains no existing Synkronus application tables and its application
volume contains no persistent files. Empty directories initialized
from the container image are acceptable.

Never restore over the source database or application volume.

Once the database is ready, run the following. If either step fails, investigate and retry with fresh targets before starting the server.

```bash
(
  set -eu
  docker compose exec -T "$db_service" pg_restore --exit-on-error --single-transaction \
    --no-owner --no-privileges -U "$db_user" -d "$db_name" < "$backup/database.dump"
  docker compose run --rm --no-deps -T --entrypoint tar synkronus -C /app/data -xzf - < "$backup/data.tar.gz"
  docker compose up -d
  docker compose ps
)
```

Keep client traffic blocked until the recovery acceptance checks pass. Preserve the original deployment until recovery is confirmed.

## Recovery acceptance checklist

| Check | Verification |
|---|---|
| Health | Confirm the expected release responds to `/health`. |
| Authentication | Sign in using a restored account. |
| Observations | Compare identifiers, totals and synchronized records. |
| Synchronization | Compare repository generation and version. |
| References | Resolve expected attachment references against the manifest. |
| Attachments | Compare original and processed sizes and SHA-256 hashes. |
| Bundles | Compare active version, history, archives and active form content. |
| Persistent files | Compare the complete inventory and checksums. |
| Permissions | Verify permitted operations and unauthorized request rejection. |
| Source preservation | Confirm source health and baseline integrity. |

A successful attachment download alone does not prove original-file
recovery. An `original=true` request may return the processed
representation when the original is unavailable. Verify the returned
bytes against the expected original checksum.

### Exercise a missing-file negative control

Perform this exercise only on an isolated recovery destination
containing synthetic data.

1. Select an attachment with different original and processed hashes.
2. Confirm both representations match the recovery baseline.
3. Temporarily move the original outside the attachment lookup path.
4. Confirm the integrity check detects the missing or mismatched original.
5. Restore the file even if verification fails.
6. Recheck both representations, persistent files, database counts and health.

Retain the temporary file location for recovery after interruption.
Never remove the only copy of an attachment.

### Independent recovery sign-off

A second tester should reproduce installation and restoration on
a separate isolated server.

Record the following in a redacted report:

- Tester, date, release digest and runtime versions.
- Installation, database startup and installer rerun results.
- Backup duration, service interruption and full restoration duration.
- Observation totals, references and attachment checksums.
- Active bundle version and version history.
- Account permission and negative-control results.
- Source preservation and outstanding limitations.
- Independent tester sign-off.

Mark unperformed checks as not tested. Same-host rehearsals do not
replace independent restoration on another server.

Keep credentials, tokens, database dumps, password hashes and private
configuration out of public reports. Reconnect clients only after
the recovery acceptance checks pass.

## Local rehearsal evidence

On 25 December 2026, a preliminary rehearsal used Synkronus
`v1.4.0`, PostgreSQL 17 and rootless Podman. Two isolated stacks
on one physical host used separate containers, databases,
persistent volumes and loopback endpoints.

These results establish a local baseline for
[issue #1144](https://github.com/OpenDataEnsemble/ode/issues/1144),
not certification of the upcoming release.

| Verification | Source | Restored destination |
|---|---|---|
| Observations | 3 | 3 |
| Attachment manifest entries | 2 | 2 |
| Original attachment hashes | 2 | Both matched |
| Processed attachment hashes | 2 | Both matched |
| Persistent file checksums | 20 | All matched |
| Missing attachment references | 0 | 0 |
| Repository generation | 1 | 1 |
| Synchronization version | 10 | 10 |
| Bundle history | `0001`, `0002` | Both preserved |
| Active bundle | `0002` | `0002` |
| Administrator accounts | 1 | 1 |
| Server health | Passed | Passed |

### Installation results

| Check | Result |
|---|---|
| Installer configuration generation | Passed |
| Database initialization and role | Passed |
| Database readiness before application startup | Passed |
| Isolated proxy health endpoint | Passed |
| Initial administrator authentication | Passed |
| Installer rerun protection | Passed |
| Original administrator login after rerun | Passed |
| Persistent storage after container recreation | Passed |
| Unmodified public HTTPS deployment | Not tested |
| Independent installation | Pending |

The installer rejected a repeat installation without changing
configuration. The original administrator could still authenticate.

### Recovery results

- Backup completed in approximately six seconds, including
  approximately three seconds of service interruption.
- A missing-original negative control returned the processed
  fallback. Original checksum verification detected the mismatch.
- Restoring the missing original recovered the expected checksum.
- All 23 authorization assertions passed.
- Temporary read-only and read-write accounts were removed.
- Both servers remained healthy, with unchanged persistent file
  checksums and database inventory counts.

The destination initially contained empty directories initialized
from the image. Restoration resumed after confirming that no
persistent files existed. The restored database was preserved.

### Limitations and outstanding verification

- Both stacks ran on the same physical host.
- Independent installation and restoration remain outstanding.
- Only the administrator account was restored from backup.
  Other roles were created after restoration.
- Read-write authorization was verified using an empty sync push.
  Persistence of new records under that role was not tested.
- Synthetic observation persistence was verified through the API,
  not through Formulus UI or complete form-schema validation.
- The resumed restoration stage took approximately two seconds.
  Full end-to-end restoration duration was not measured.
- Matching database counts do not establish byte-for-byte equality.
  Authentication and sync may update operational metadata.
- The one-line system installer, public HTTPS deployment and
  automated backup scheduling were not exercised.

Repeat the checklist against the approved release candidate and
obtain independent tester sign-off before declaring recovery ready.
