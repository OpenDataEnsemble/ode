---
sidebar_position: 15
---

# Back up and restore the server

How to back up a Synkronus server's PostgreSQL database and app bundle storage, and how to restore them. Run these commands from the folder that holds your `docker-compose.yml`. Adjust the user and database names if you changed them from the defaults in the [Deployment guide](/docs/guides/deployment).

## Back up and restore with Docker Compose

### Database Backup

```bash
# Create backup
docker compose exec postgres pg_dump -U synkronus_user synkronus > backup-$(date +%Y%m%d).sql

# Automated daily backups (add to crontab)
0 2 * * * cd ~/synkronus && docker compose exec -T postgres pg_dump -U synkronus_user synkronus > /backups/synkronus-$(date +\%Y\%m\%d).sql
```

### Database Restore

```bash
# Restore from backup
docker compose exec -T postgres psql -U synkronus_user synkronus < backup-20250114.sql
```

### Full System Backup

```bash
# Backup everything
tar czf synkronus-full-backup-$(date +%Y%m%d).tar.gz \
  docker-compose.yml \
  nginx.conf \
  $(docker volume inspect synkronus_postgres-data --format '{{ .Mountpoint }}') \
  $(docker volume inspect synkronus_app-bundles --format '{{ .Mountpoint }}')
```
