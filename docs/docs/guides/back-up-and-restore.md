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

Check `/health`, sign in, compare observation counts with the source, open a known attachment and verify the active bundle and its history. Only then reconnect clients. Keep the original deployment intact until recovery is confirmed.
