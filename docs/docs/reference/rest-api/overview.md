---
sidebar_position: 1
---

# REST API overview

Synkronus, the ODE server, exposes one HTTP API. Formulus, the Portal, the `synk` CLI and ODE Desktop all use it, and so can your own tools. The full contract is the OpenAPI specification in the repository: [`synkronus/openapi/synkronus.yaml`](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml).

## Base URL

Every endpoint lives under `/api` on your server, except the health check:

```
https://synkronus.example.org/api/...
GET https://synkronus.example.org/health
```

For local development the server listens on `http://localhost:8080`.

## Required headers

| Header | When | Value |
|---|---|---|
| `Authorization` | Every request except `/health`, `/api/auth/login` and `/api/auth/refresh` | `Bearer <token>` |
| `x-ode-version` | Most endpoints (see each endpoint) | The client's semantic version, for example `1.3.2`. Its major version must match the server's. |
| `x-repository-generation` | Sync and attachment endpoints (optional) | The repository epoch the client last saw. A mismatch returns `409` after an admin reset. |

## Getting a token

```bash
TOKEN=$(curl -s -X POST https://synkronus.example.org/api/auth/login \
  -H "x-ode-version: 1.3.2" \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"your-password"}' | jq -r .token)

curl -H "Authorization: Bearer $TOKEN" -H "x-ode-version: 1.3.2" \
  https://synkronus.example.org/api/app-bundle/manifest
```

The login response holds `token`, `refreshToken` and `expiresAt` (Unix time). Use `POST /api/auth/refresh` to get a new token before it expires. See [Authentication API](./authentication).

## Endpoint groups

| Group | Paths | Page |
|---|---|---|
| Authentication and users | `/api/auth/*`, `/api/users/*` | [Authentication API](./authentication) |
| Sync | `/api/sync/pull`, `/api/sync/push`, `/api/admin/repository/reset` | [Sync API](./sync) |
| Attachments | `/api/attachments/*` | [Attachments API](./attachments) |
| App bundles | `/api/app-bundle/*` | [App Bundle API](./app-bundle) |
| Data export | `/api/dataexport/parquet`, `/api/dataexport/raw-json` | [OpenAPI spec](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml) |
| Status | `/health`, `/api/version`, `/api/versions`, `/api/stats/observations` | [OpenAPI spec](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml) |

## Errors

Errors return a non-2xx status and a JSON body. Most endpoints use this shape:

```json
{
  "error": "Repository was reset",
  "message": "Optional human-readable detail",
  "code": "repository_reset_required"
}
```

Some validation errors use the RFC 7807 problem format (`type`, `title`, `status`, `detail`, and an optional `errors` list of `{field, message}`).

| Status | Meaning |
|---|---|
| 400 | The request is malformed or fails validation |
| 401 | The token is missing, invalid or expired |
| 403 | The user's role doesn't allow this action (for example, a non-admin uploading a bundle) |
| 404 | The resource doesn't exist |
| 409 | The repository epoch doesn't match the server; the client must pull and realign |
| 426 | Upgrade Required. Use a client whose `x-ode-version` major version matches the server’s. |
| 500 | Server error; check the server logs |

## Interactive spec

Each server also serves its own copy of the specification at `/openapi/synkronus.yaml`, with Swagger UI at `/openapi/swagger`.

## Versions

`GET /api/versions` lists the API contract versions the server supports, and `GET /api/version` returns the server build and system information. Clients send their own version in `x-ode-version`, and the server rejects clients whose major version differs.

## Related

- [How sync works](/docs/explanation/how-sync-works)
- [Synkronus CLI](/docs/reference/synkronus-cli), which wraps this API
