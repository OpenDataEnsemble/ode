---
sidebar_position: 5
---

# App Bundle API

Endpoints for publishing app bundles, switching the active version, and downloading bundle files to devices.

This page is generated from the Synkronus OpenAPI specification, [`synkronus/openapi/synkronus.yaml`](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml). If the two disagree, the specification wins. Every request except `/health` needs a bearer token; see [Authentication API](/docs/reference/rest-api/authentication).

## Endpoints

| Method | Path | Summary |
|---|---|---|
| `GET` | `/api/app-bundle/changes` | Get changes between two app bundle versions |
| `GET` | `/api/app-bundle/manifest` | Get the current custom app bundle manifest |
| `GET` | `/api/app-bundle/download/{path}` | Download a specific file from the app bundle |
| `GET` | `/api/app-bundle/download-zip` | Download the active app bundle as a single ZIP |
| `GET` | `/api/app-bundle/versions` | Get a list of available app bundle versions |
| `POST` | `/api/app-bundle/push` | Upload a new app bundle (admin only) |
| `POST` | `/api/app-bundle/switch/{version}` | Switch to a specific app bundle version (admin only) |

## `GET /api/app-bundle/changes`

Get changes between two app bundle versions.

Compares two versions of the app bundle and returns detailed changes

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `current` | query | string | no | The current version (defaults to latest) |
| `target` | query | string | no | The target version to compare against (defaults to previous version) |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Successfully retrieved changes between versions | `ChangeLog` (`application/json`) |
| 400 | Invalid version format or parameters | `ErrorResponse` (`application/json`) |
| 404 | One or both versions not found | `ErrorResponse` (`application/json`) |
| 500 | Internal server error | `ErrorResponse` (`application/json`) |

## `GET /api/app-bundle/manifest`

Get the current custom app bundle manifest.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-ode-client-id` | header | string | no | Optional client instance id for correlating app bundle checks with presence. |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Bundle file list | `AppBundleManifest` (`application/json`) |

## `GET /api/app-bundle/download/{path}`

Download a specific file from the app bundle.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `path` | path | string | yes |  |
| `preview` | query | boolean | no | If true, returns the file from the latest version including unreleased changes |
| `if-none-match` | header | string | no |  |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | File content | string (binary) (`application/octet-stream`) |
| 304 | Not Modified |  |

## `GET /api/app-bundle/download-zip`

Download the active app bundle as a single ZIP.

Returns the full custom app bundle archive for the active version as `application/zip`.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | ZIP archive of the app bundle | string (binary) (`application/zip`) |
| 401 | Unauthorized | `ErrorResponse` (`application/json`) |
| 404 | Bundle zip not available | `ErrorResponse` (`application/json`) |
| 500 | Internal server error | `ErrorResponse` (`application/json`) |

## `GET /api/app-bundle/versions`

Get a list of available app bundle versions.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | List of available app bundle versions | `AppBundleVersions` (`application/json`) |

## `POST /api/app-bundle/push`

Upload a new app bundle (admin only).

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`multipart/form-data`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | App bundle successfully uploaded | `AppBundlePushResponse` (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |
| 413 | File too large | `ProblemDetail` (`application/problem+json`) |

## `POST /api/app-bundle/switch/{version}`

Switch to a specific app bundle version (admin only).

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `version` | path | string | yes | Version identifier to switch to |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Successfully switched to the specified version | object (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |
| 404 | Version not found | `ProblemDetail` (`application/problem+json`) |

## Schemas

### `ChangeLog`

| Field | Type | Required | Description |
|---|---|---|---|
| `compare_version_a` | string | no |  |
| `compare_version_b` | string | no |  |
| `form_changes` | boolean | no |  |
| `ui_changes` | boolean | no |  |
| `new_forms` | array of `FormDiff` | no |  |
| `removed_forms` | array of `FormDiff` | no |  |
| `modified_forms` | array of `FormModification` | no |  |

### `AppBundleManifest`

| Field | Type | Required | Description |
|---|---|---|---|
| `files` | array of `AppBundleFile` | yes |  |
| `version` | string | yes |  |
| `generatedAt` | string (date-time) | yes |  |
| `hash` | string | yes |  |

### `AppBundleVersions`

| Field | Type | Required | Description |
|---|---|---|---|
| `versions` | array of string | yes |  |

### `AppBundlePushResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `message` | string | yes |  |
| `manifest` | `AppBundleManifest` | yes |  |

## Related

- [REST API overview](/docs/reference/rest-api/overview)
- [How sync works](/docs/explanation/how-sync-works)
