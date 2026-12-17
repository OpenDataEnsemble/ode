---
sidebar_position: 2
---

# Authentication API

Endpoints for signing in, refreshing tokens and managing users. Synkronus uses JSON Web Tokens (JWT): sign in once, then send the token as `Authorization: Bearer <token>` on every other request.

This page is generated from the Synkronus OpenAPI specification, [`synkronus/openapi/synkronus.yaml`](https://github.com/OpenDataEnsemble/ode/blob/dev/synkronus/openapi/synkronus.yaml). If the two disagree, the specification wins. `/api/auth/login` and `/api/auth/refresh` need no token; the user endpoints do.

## Endpoints

| Method | Path | Summary |
|---|---|---|
| `POST` | `/api/auth/login` | Authenticate user and return JWT tokens |
| `POST` | `/api/auth/refresh` | Refresh JWT token |
| `POST` | `/api/users/create` | Create a new user (admin only) |
| `GET` | `/api/users` | List all users (admin only) |
| `DELETE` | `/api/users/{username}` | Delete a user (admin only) |
| `POST` | `/api/users/reset-password` | Reset user password (admin only) |
| `POST` | `/api/users/change-password` | Change user password (authenticated user)'s password |

## Roles

Each user has one role. The server checks it on every protected endpoint.

| Role | Can |
|---|---|
| `read-only` | Pull observations, download bundles and attachments, export data, view stats |
| `read-write` | Everything `read-only` can, plus push observations and upload attachments |
| `admin` | Everything, plus manage users, publish and switch app bundles, and reset the repository |

Any signed-in user can change their own password with `POST /api/users/change-password`.

:::note
The server routes user deletion at `DELETE /api/users/delete/{username}`. The OpenAPI file lists it as `/api/users/{username}`.
:::

## `POST /api/auth/login`

Authenticate user and return JWT tokens.

Obtain a JWT token by providing username and password

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Authentication successful | `AuthResponse` (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Authentication failed | `ProblemDetail` (`application/problem+json`) |
| 413 | Authentication request exceeds the configured size limit | `ErrorResponse` (`application/json`) |
| 429 | Too many authentication attempts | `ErrorResponse` (`application/json`) |

## `POST /api/auth/refresh`

Refresh JWT token.

Obtain a new JWT token using a refresh token

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Token refresh successful | `AuthResponse` (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Invalid or expired refresh token | `ProblemDetail` (`application/problem+json`) |
| 413 | Authentication request exceeds the configured size limit | `ErrorResponse` (`application/json`) |
| 429 | Too many authentication attempts | `ErrorResponse` (`application/json`) |

## `POST /api/users/create`

Create a new user (admin only).

Create a new user with specified username, password, and role

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 201 | User created successfully | `UserResponse` (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |
| 409 | Conflict - Username already exists | `ProblemDetail` (`application/problem+json`) |

## `GET /api/users`

List all users (admin only).

Retrieve a list of all users in the system. Admin access required.
Each item may include optional `presence` (last-seen per client, bundle/Ode hints) when the server has recorded activity.

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |
| `x-ode-client-id` | header | string | no | Optional client instance id (browser/CLI); used for presence when sent with authenticated requests. |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | List of all users | array of `UserListItem` (`application/json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |

## `DELETE /api/users/{username}`

Delete a user (admin only).

Delete a user by username

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `username` | path | string | yes | Username of the user to delete |
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | User deleted successfully | object (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |
| 404 | User not found | `ProblemDetail` (`application/problem+json`) |

## `POST /api/users/reset-password`

Reset user password (admin only).

Reset password for a specified user

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Password reset successfully | object (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized | `ProblemDetail` (`application/problem+json`) |
| 403 | Forbidden - Admin role required | `ProblemDetail` (`application/problem+json`) |
| 404 | User not found | `ProblemDetail` (`application/problem+json`) |

## `POST /api/users/change-password`

Change user password (authenticated user)'s password.

Change password for the currently authenticated user

**Parameters**

| Name | In | Type | Required | Description |
|---|---|---|---|---|
| `x-ode-version` | header | string | yes | Client semantic version; the major segment must match the server. Optional leading v/V and semver pre-release/build suffixes are accepted (same rules as Synkronus). |

**Request body** (`application/json`): object

**Responses**

| Status | Description | Body |
|---|---|---|
| 200 | Password changed successfully | object (`application/json`) |
| 400 | Bad request | `ProblemDetail` (`application/problem+json`) |
| 401 | Unauthorized or incorrect current password | `ProblemDetail` (`application/problem+json`) |

## Schemas

### `AuthResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `token` | string | yes |  |
| `refreshToken` | string | yes |  |
| `expiresAt` | integer (int64) | yes |  |

### `UserResponse`

| Field | Type | Required | Description |
|---|---|---|---|
| `username` | string | yes |  |
| `role` | string (`read-only`, `read-write`, `admin`) | yes |  |
| `createdAt` | string (date-time) | yes |  |

## Related

- [REST API overview](/docs/reference/rest-api/overview)
- [How sync works](/docs/explanation/how-sync-works)
