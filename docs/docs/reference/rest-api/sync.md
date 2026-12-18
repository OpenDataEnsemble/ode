---
sidebar_position: 4
---

# Sync API

Endpoints that Formulus and other clients use to pull and push observations, plus the admin endpoint that resets sync data.

This page is generated from the Synkronus OpenAPI specification, [`synkronus/openapi/synkronus.yaml`](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml). If the two disagree, the specification wins. Every request except `/health` needs a bearer token; see [Authentication API](/docs/reference/rest-api/authentication).

## Endpoints

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/sync/pull` | Pull updated records since last sync |
| `POST` | `/api/sync/push` | Push new or updated records to the server |
| `POST` | `/api/admin/repository/reset` | Irreversibly wipe server observation and attachment sync data (admin only) |

## `POST /api/sync/pull`

Pull updated records since last sync.

Retrieves records that have changed since a specified version.

**Pagination Pattern:**
1. Send initial request with `since.version` (or omit for all records)
2. Process returned records
3. If `has_more` is true, make next request using `change_cutoff` as the new `since.version`
4. Repeat until `has_more` is false

Example pagination flow:
- Request 1: `since: {version: 100}` → Response: `change_cutoff: 150, has_more: true`
- Request 2: `since: {version: 150}` → Response: `change_cutoff: 200, has_more: false`

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `schemaType` | query | string | no | Filter by schemaType |
| `limit` | query | integer | no | Maximum number of records to return |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-ode-client-id` | header | string | no | Optional client instance id; improves per-device presence when combined with sync body `client_id`. |
| `x-repository-generation` | header | integer (int64) | no | Client repository epoch; must match the server. Omitted or invalid values are treated as 1. Successful responses include the current epoch in JSON and in this header. |

**Request body** (`application/json`): `SyncPullRequest`

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Sync data | `SyncPullResponse` (`application/json`) |
| 409 | Repository epoch mismatch (e.g. after admin hard reset). Client must align repository_generation before pulling. | `ErrorResponse` (`application/json`) |

## `POST /api/sync/push`

Push new or updated records to the server.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-ode-client-id` | header | string | no | Optional client instance id; improves per-device presence when combined with sync body `client_id`. |
| `x-repository-generation` | header | integer (int64) | no | Client repository epoch; must match the server. Omitted or invalid values are treated as 1. |

**Request body** (`application/json`): `SyncPushRequest`

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Sync result | `SyncPushResponse` (`application/json`) |
| 409 | Repository epoch mismatch (e.g. after admin hard reset). Client must pull current state and align repository_generation before pushing. | `ErrorResponse` (`application/json`) |

## `POST /api/admin/repository/reset`

Irreversibly wipe server observation and attachment sync data (admin only).

Destructive operation: deletes all observations and attachment manifest rows, resets the observation stream cursor, increments repository_generation, and clears attachment files on disk. App bundles are not removed. Requires body `{ "confirm": "RESET_REPOSITORY" }`.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): `RepositoryResetRequest`

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Reset completed | `RepositoryResetResponse` (`application/json`) |
| 400 | Invalid confirmation body | `ErrorResponse` (`application/json`) |
| 401 | Unauthorized | `ErrorResponse` (`application/json`) |
| 403 | Forbidden (non-admin) | `ErrorResponse` (`application/json`) |
| 500 | Internal server error | `ErrorResponse` (`application/json`) |

## Schemas

### `SyncPullRequest`

| Field | Type | Required | Description |
|---|---|---|---|
| `client_id` | string | yes |  |
| `repository_generation` | integer (int64) | no | Optional body copy of epoch; header x-repository-generation wins when both are sent. Must match the server or the request returns 409. |
| `since` | object | no | Optional pagination cursor indicating the last seen change |
| `schema_types` | array of string | no |  |

### `SyncPullResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `current_version` | integer | yes | Current database version number that increments with each update |
| `repository_generation` | integer (int64) | yes | Monotonic repository epoch (increments on admin hard reset only) |
| `records` | array of `Observation` | yes |  |
| `change_cutoff` | integer | yes | Version number of the last change included in this response. Use this as the next 'since.version' for pagination. |
| `has_more` | boolean | no | Indicates if there are more records available beyond this response |
| `sync_format_version` | string | no |  |

### `SyncPushRequest`

| Field | Type | Required | Description |
|---|---|---|---|
| `transmission_id` | string (uuid) | yes |  |
| `client_id` | string | yes |  |
| `repository_generation` | integer (int64) | no | Optional body copy of epoch; header x-repository-generation wins when both are sent. |
| `records` | array of `Observation` | yes |  |

### `SyncPushResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `current_version` | integer | yes | Current database version number after processing the push |
| `repository_generation` | integer (int64) | yes |  |
| `success_count` | integer | yes |  |
| `failed_records` | array of object | no |  |
| `warnings` | array of object | no |  |

### `RepositoryResetRequest`

| Field | Type | Required | Description |
|---|---|---|---|
| `confirm` | string (`RESET_REPOSITORY`) | yes | Must be exactly RESET_REPOSITORY to authorize destructive reset |

### `RepositoryResetResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `repository_generation` | integer (int64) | yes | New repository epoch after reset |
| `message` | string | yes |  |

### `Observation`

| Field | Type | Required | Description |
|---|---|---|---|
| `observation_id` | string | yes |  |
| `form_type` | string | yes |  |
| `form_version` | string | yes |  |
| `data` | object | yes | Arbitrary JSON object containing form data |
| `created_at` | string (date-time) | yes |  |
| `updated_at` | string (date-time) | yes |  |
| `synced_at` | string (date-time) | no |  |
| `deleted` | boolean | yes |  |
| `geolocation` | object | no | Optional geolocation data for the observation |
| `author` | string | no | Optional author/creator identifier for the observation (e.g. username) |
| `device_id` | string | no | Optional client device identifier for the observation |
| `tags` | array of string | no | Optional list of string tags (labeling, extensions, data cleaning) |

## Related

- [REST API overview](/docs/reference/rest-api/overview)
- [How sync works](/docs/explanation/how-sync-works)
