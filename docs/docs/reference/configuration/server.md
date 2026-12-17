---
sidebar_position: 1
---

# Server configuration

Every setting that controls a Synkronus server: environment variables, the database connection, Docker Compose, secrets, logging and resources. For the variables the container reads at start-up, also see [Synkronus Server — Configuration](/docs/reference/synkronus-server#configuration). For production hardening, see [Security](/docs/reference/security).

## Environment and files

Synkronus is configured using environment variables. You can use either environment variables directly or a `.env` file for local development.

### Configuration File Locations

For local development, create a `.env` file in one of these locations (searched in order):

1. Current working directory (where you run the command from)
2. Same directory as the executable
3. Parent directory of the executable

### Required Configuration

| Variable | Description | Example |
|----------|-------------|---------|
| `DB_CONNECTION` | PostgreSQL connection string | `postgres://user:password@localhost:5432/synkronus?sslmode=disable` |
| `JWT_SECRET` | Secret key for JWT token signing (minimum 32 characters) | Generate with `openssl rand -base64 32` |

### Optional Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `8080` | HTTP server port |
| `LOG_LEVEL` | `info` | Logging level: `debug`, `info`, `warn`, or `error` |
| `APP_BUNDLE_PATH` | `./data/app-bundles` | Directory path for app bundle storage |
| `MAX_VERSIONS_KEPT` | `5` | Maximum number of app bundle versions to retain |
| `ADMIN_USERNAME` | `admin` | Initial admin username |
| `ADMIN_PASSWORD` | `admin` | Initial admin password (must be changed in production) |

### Example Configuration File

```bash
# Server Configuration
PORT=8080
DB_CONNECTION=postgres://synkronus:password@localhost:5432/synkronus?sslmode=disable
JWT_SECRET=your-secret-key-change-this-in-production
LOG_LEVEL=info
APP_BUNDLE_PATH=./data/app-bundles
MAX_VERSIONS_KEPT=5

# Admin Configuration
ADMIN_USERNAME=admin
ADMIN_PASSWORD=change-this-password
```

### Database Connection String Format

The `DB_CONNECTION` string follows PostgreSQL connection URI format:

```
postgres://[user[:password]@][host][:port][/database][?param1=value1&...]
```

**Components:**
- `user`: Database username
- `password`: Database password
- `host`: Database hostname or IP address
- `port`: Database port (default: 5432)
- `database`: Database name
- `sslmode`: SSL mode (`disable`, `require`, `verify-full`, etc.)

**Examples:**

```bash
# Local development
DB_CONNECTION=postgres://synkronus:password@localhost:5432/synkronus?sslmode=disable

# Remote database
DB_CONNECTION=postgres://synkronus:password@db.example.com:5432/synkronus?sslmode=require

# Docker Compose
DB_CONNECTION=postgres://synkronus:password@postgres:5432/synkronus?sslmode=disable
```

## Docker Compose

### Docker Compose Configuration

When using Docker Compose, configuration is set in the `docker-compose.yml` file:

```yaml
services:
  synkronus:
    image: ghcr.io/opendataensemble/synkronus:latest
    environment:
      PORT: 8080
      DB_CONNECTION: postgres://synkronus:password@postgres:5432/synkronus?sslmode=disable
      JWT_SECRET: your-secret-key
      LOG_LEVEL: info
      APP_BUNDLE_PATH: /app/data/app-bundles
      MAX_VERSIONS_KEPT: 5
    volumes:
      - app-bundles:/app/data/app-bundles
    depends_on:
      - postgres
```

### Environment File

You can also use a `.env` file with Docker Compose:

```bash
# .env file
DB_CONNECTION=postgres://synkronus:password@postgres:5432/synkronus?sslmode=disable
JWT_SECRET=your-secret-key
LOG_LEVEL=info
```

Reference in `docker-compose.yml`:

```yaml
services:
  synkronus:
    env_file:
      - .env
```

## Secrets

### JWT Secret

Generate a strong JWT secret:

```bash
# Using OpenSSL
openssl rand -base64 32

# Using PowerShell (Windows)
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Minimum 0 -Maximum 256 }))
```

**Important:** Use a different secret for each environment (development, staging, production).

### Database Passwords

Generate strong database passwords:

```bash
# Generate random password
openssl rand -base64 24
```

### Admin Password

Change the default admin password immediately after deployment:

```bash
# Via API
curl -X POST https://your-server.com/users/change-password \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"current_password":"admin","new_password":"new-secure-password"}'
```

## Logging

### Log Levels

| Level | Description | Use Case |
|-------|-------------|----------|
| `debug` | Detailed diagnostic information | Development, troubleshooting |
| `info` | General informational messages | Production (default) |
| `warn` | Warning messages | Production |
| `error` | Error messages only | Production (minimal logging) |

### Log Output

Logs are written to standard output (stdout) and can be captured by:

- Docker logging drivers
- Systemd journal
- Log aggregation services (e.g., Fluentd, Logstash)

### Docker Logging

Configure Docker logging in `docker-compose.yml`:

```yaml
services:
  synkronus:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

## Performance

### PostgreSQL Settings

Optimize PostgreSQL for your workload:

```yaml
services:
  postgres:
    command:
      - "postgres"
      - "-c"
      - "max_connections=100"
      - "-c"
      - "shared_buffers=256MB"
      - "-c"
      - "effective_cache_size=1GB"
```

### Resource Limits

Set resource limits in Docker Compose:

```yaml
services:
  synkronus:
    deploy:
      resources:
        limits:
          cpus: '1.0'
          memory: 512M
        reservations:
          cpus: '0.5'
          memory: 256M
```

## Checking the configuration

### Verify Configuration

Test your configuration:

```bash
# Check environment variables are set
docker compose config

# Test database connection
docker compose exec synkronus sh -c 'apk add postgresql-client && psql "$DB_CONNECTION"'

# Check server health
curl http://localhost:8080/health
```

### Common Configuration Issues

**Problem**: Database connection fails

**Solution**: Verify `DB_CONNECTION` string format and database accessibility.

**Problem**: JWT authentication fails

**Solution**: Ensure `JWT_SECRET` is at least 32 characters and matches across all instances.

**Problem**: App bundles not persisting

**Solution**: Verify `APP_BUNDLE_PATH` is set and volume is properly mounted.
