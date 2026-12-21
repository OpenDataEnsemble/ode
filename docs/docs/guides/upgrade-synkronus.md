---
sidebar_position: 16
---

# Upgrade Synkronus

How to move a Synkronus server set up with the [Synkronus Quickstart](/docs/getting-started/synkronus-quickstart) to a newer version. [Back up the server](/docs/guides/back-up-and-restore) before you start.

## Upgrade from older app bundle paths

If you previously used older paths for app bundles:

1. **Stop the stack:**
   ```bash
   podman compose down
   ```

2. **Backup the data volume:**
   ```bash
   docker run --rm \
     -v <your_appdata_volume>:/data \
     -v "$(pwd)":/backup alpine \
     tar czf /backup/backup.tgz -C /data .
   ```

3. **Run the migration script:**
   ```bash
   chmod +x ./utilities/migrate-synkronus-data.sh
   podman run --rm \
     -v <volume_name>:/data:Z \
     -v "$PWD/utilities/migrate-synkronus-data.sh:/migrate.sh:ro,Z" \
     docker.io/library/alpine:3.21 \
     sh /migrate.sh /data
   ```

4. **Start the new version:**
   ```bash
   podman compose up -d
   ```

See [upgrade-path.md](https://github.com/OpenDataEnsemble/synkronus-quickstart/blob/main/upgrade-path.md) for full details.
