---
sidebar_position: 6
---

# Attachments API

Endpoints for uploading, downloading and listing the files attached to observations, such as photos and audio.

This page is generated from the Synkronus OpenAPI specification, [`synkronus/openapi/synkronus.yaml`](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml). If the two disagree, the specification wins. Every request except `/health` needs a bearer token; see [Authentication API](/docs/reference/rest-api/authentication).

## Endpoints

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/attachments/manifest` | Get attachment manifest for incremental sync |
| `GET` | `/api/attachments/export-zip` | Download all attachments as a streamed ZIP |
| `PUT` | `/api/attachments/{attachment_id}` | Upload a new attachment with specified ID |
| `GET` | `/api/attachments/{attachment_id}` | Download an attachment by ID |
| `HEAD` | `/api/attachments/{attachment_id}` | Check if an attachment exists |

## `POST /api/attachments/manifest`

Get attachment manifest for incremental sync.

Returns a manifest of attachment changes (new, updated, deleted) since a specified data version

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-repository-generation` | header | integer (int64) | no | Client repository epoch; must match the server. Omitted or invalid values are treated as 1. |

**Request body** (`application/json`): `AttachmentManifestRequest`

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Attachment manifest with changes since specified version | `AttachmentManifestResponse` (`application/json`) |
| 409 | Repository epoch mismatch | `ErrorResponse` (`application/json`) |
| 400 | Invalid request parameters | `ErrorResponse` (`application/json`) |
| 401 | Unauthorized | `ErrorResponse` (`application/json`) |
| 500 | Internal server error | `ErrorResponse` (`application/json`) |

## `GET /api/attachments/export-zip`

Download all attachments as a streamed ZIP.

Returns a ZIP containing every attachment whose latest manifest operation is create or update. Entry paths correspond to attachment IDs. Large exports stream without buffering the full archive in memory.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | ZIP archive stream | string (binary) (`application/zip`) |
| 401 | Unauthorized | `ErrorResponse` (`application/json`) |
| 403 | Forbidden | `ErrorResponse` (`application/json`) |
| 500 | Internal server error | `ErrorResponse` (`application/json`) |
| 503 | Attachment storage is not available | `ErrorResponse` (`application/json`) |

## `PUT /api/attachments/{attachment_id}`

Upload a new attachment with specified ID.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `attachment_id` | path | string | yes |  |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-repository-generation` | header | integer (int64) | no | Client repository epoch; must match the server. Omitted or invalid values are treated as 1. |

**Request body** (`multipart/form-data`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Successful upload | object (`application/json`) |
| 400 | Bad request (missing or invalid file) |  |
| 401 | Unauthorized |  |
| 403 | Authenticated account does not have write access |  |
| 413 | Attachment or multipart request exceeds the configured upload limit | `ErrorResponse` (`application/json`) |
| 409 | Conflict — attachment already exists, or repository_generation mismatch (epoch; align before upload) | `ErrorResponse` (`application/json`) |

## `GET /api/attachments/{attachment_id}`

Download an attachment by ID.

Downloads the processed attachment by default. If `original=true` (or `1` / `yes`) and an uncompressed sibling exists, the original file is returned. If no original exists, the endpoint falls back to the processed attachment.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `attachment_id` | path | string | yes |  |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `original` | query | string | no | Prefer the original (uncompressed) attachment when available. Truthy values: `true`, `1`, `yes` (case-insensitive). Falls back to processed file when no original exists. |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | The binary attachment content | string (binary) (`application/octet-stream`) |
| 401 | Unauthorized |  |
| 404 | Attachment not found |  |

## `HEAD /api/attachments/{attachment_id}`

Check if an attachment exists.

Checks whether the attachment is available for download. If `original=true` (or `1` / `yes`), existence is checked against the original file first, with fallback to the processed file.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `attachment_id` | path | string | yes |  |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `original` | query | string | no | Prefer the original (uncompressed) attachment when available. Truthy values: `true`, `1`, `yes` (case-insensitive). Falls back to processed file when no original exists. |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Attachment exists |  |
| 401 | Unauthorized |  |
| 404 | Attachment not found |  |

## Schemas

### `AttachmentManifestRequest`

| Field | Type | Required | Description |
|---|---|---|---|
| `client_id` | string | yes | Unique identifier for the client requesting the manifest |
| `since_version` | integer | yes | Data version number from which to get attachment changes (0 for all attachments) |
| `repository_generation` | integer (int64) | no | Optional body copy of epoch; header wins when both are sent. |

### `AttachmentManifestResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `current_version` | integer | yes | Current database version number |
| `repository_generation` | integer (int64) | yes | Monotonic repository epoch |
| `operations` | array of `AttachmentOperation` | yes | List of attachment operations to perform |
| `total_download_size` | integer | no | Total size in bytes of all attachments to download |
| `operation_count` | object | no | Count of operations by type |

## Related

- [REST API overview](/docs/reference/rest-api/overview)
- [How sync works](/docs/explanation/how-sync-works)
