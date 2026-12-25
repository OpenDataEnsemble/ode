#!/usr/bin/env python3
"""Provision and verify synthetic release-test accounts."""

import argparse
import json
import secrets
import urllib.error
import urllib.request
from pathlib import Path

from configure import write_private
from manage import (
    load_run,
    read_private,
    require,
    verify_health,
    verify_resources,
)


ACCOUNT_ROLES = {
    "release-setup": "admin",
    "release-field-a": "read-write",
    "release-field-b": "read-write",
    "release-reader": "read-only",
}


def setup_retirement_started(directory):
    """Prevent setup account recreation after retirement begins."""
    return any(
        path.exists() or path.is_symlink()
        for path in (
            directory / "setup-retirement.json",
            directory / "administrator-retirement-attempt.json",
        )
    )


def expected_roles(directory):
    """Return the account inventory appropriate to the run lifecycle."""
    return {
        username: role
        for username, role in ACCOUNT_ROLES.items()
        if username != "release-setup"
        or not setup_retirement_started(directory)
    }


def begin_setup_retirement(directory, run_id):
    """Persist retirement intent before deleting the setup account."""
    marker = directory / "setup-retirement.json"

    require(
        not marker.exists() and not marker.is_symlink(),
        "Retirement already initiated; inspect the private journal.",
    )

    write_private(
        marker,
        json.dumps({
            "run_id": run_id,
            "setup_recreation_allowed": False,
            "session_revocation_verified": False,
        }, indent=2) + "\n",
    )


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """Prevent authenticated requests from following redirects."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


OPENER = urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    NoRedirect(),
)


class Client:
    """Minimal client for the documented Synkronus user API."""

    def __init__(self, endpoint, version):
        self.endpoint = endpoint
        self.version = version

    def request(self, method, path, payload=None, token=None):
        headers = {
            "Accept": "application/json",
            "X-ODE-Version": self.version,
        }

        data = None

        if payload is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(payload).encode("utf-8")

        if token:
            headers["Authorization"] = f"Bearer {token}"

        request = urllib.request.Request(
            self.endpoint + path,
            data=data,
            headers=headers,
            method=method,
        )

        try:
            with OPENER.open(request, timeout=15) as response:
                status = response.status
                raw = response.read()
        except urllib.error.HTTPError as error:
            return error.code, None

        try:
            body = json.loads(raw)
        except (ValueError, UnicodeError):
            body = None

        return status, body

    def login(self, username, password):
        status, body = self.request(
            "POST",
            "/api/auth/login",
            {
                "username": username,
                "password": password,
            },
        )

        require(
            status == 200 and isinstance(body, dict),
            f"Login failed for {username}: HTTP {status}",
        )

        token = body.get("access_token") or body.get("token")

        require(
            isinstance(token, str) and bool(token),
            f"Missing access token for {username}",
        )

        return token

    def users(self, token):
        status, body = self.request(
            "GET", "/api/users", token=token
        )

        require(
            status == 200 and isinstance(body, list),
            f"User listing failed: HTTP {status}",
        )

        return {
            user["username"]: user["role"]
            for user in body
        }

    def delete_setup(self, token):
        """Delete only the dedicated temporary setup account."""
        username = "release-setup"

        for path in (
            f"/api/users/delete/{username}",
            f"/api/users/{username}",
        ):
            status, _ = self.request(
                "DELETE", path, token=token
            )

            if status == 200:
                return

            require(
                status in (404, 405),
                f"Setup account deletion failed: HTTP {status}",
            )

        raise ValueError("No supported user deletion route found.")


def connect(directory):
    """Verify run ownership before sending credentials."""
    metadata = load_run(directory)
    containers = verify_resources(metadata)

    require(
        all(item["running"] for item in containers.values()),
        "Run containers must be running.",
    )

    health = verify_health(metadata)
    version = health["version"].removeprefix("v")

    environment = dict(
        line.split("=", 1)
        for line in read_private(
            directory / "run.env"
        ).splitlines()
    )

    client = Client(metadata["endpoint"], version)

    token = client.login(
        "release-admin",
        environment["ADMIN_PASSWORD"],
    )

    return client, token


def provision(directory, client, admin_token):
    """Create dedicated accounts using private, recoverable credentials."""
    require(
        not setup_retirement_started(directory),
        "Setup administrator retirement has begun. "
        "Provision a new isolated run instead.",
    )

    path = directory / "accounts.json"

    if path.exists():
        accounts = json.loads(read_private(path))
    else:
        existing = client.users(admin_token)

        require(
            not set(existing).intersection(ACCOUNT_ROLES),
            "Synthetic accounts already exist without local credentials.",
        )

        accounts = {
            username: {
                "role": role,
                "password": secrets.token_hex(24),
            }
            for username, role in ACCOUNT_ROLES.items()
        }

        write_private(
            path,
            json.dumps(accounts, indent=2) + "\n",
        )

    require(
        set(accounts) == set(ACCOUNT_ROLES),
        "Unexpected account inventory.",
    )

    existing = client.users(admin_token)

    for username, role in ACCOUNT_ROLES.items():
        account = accounts[username]

        require(
            account["role"] == role,
            f"Role mismatch for {username}",
        )

        if username not in existing:
            status, _ = client.request(
                "POST",
                "/api/users/create",
                {
                    "username": username,
                    "password": account["password"],
                    "role": role,
                },
                admin_token,
            )

            require(
                status == 201,
                f"Account creation failed for {username}: HTTP {status}",
            )
        else:
            require(
                existing[username] == role,
                f"Existing role mismatch for {username}",
            )

        client.login(username, account["password"])

    return accounts


def verify_permissions(client, admin_token, accounts, directory):
    """Verify role assignments and denied administrative access."""
    users = client.users(admin_token)
    results = []
    roles = expected_roles(directory)

    if setup_retirement_started(directory):
        require(
            "release-setup" not in users,
            "Retirement incomplete: setup administrator still exists.",
        )

    for username, role in roles.items():
        require(
            users.get(username) == role,
            f"Unexpected server role for {username}",
        )

        token = client.login(
            username,
            accounts[username]["password"],
        )

        status, _ = client.request(
            "GET", "/api/users", token=token
        )

        expected = 200 if role == "admin" else 403

        require(
            status == expected,
            f"Unexpected user-list permission for {username}: HTTP {status}",
        )

        results.append({
            "username": username,
            "role": role,
            "user_list_status": status,
            "passed": True,
        })

    return results


def retire_setup(client, admin_token, accounts):
    """Remove the temporary administrator after setup."""
    users = client.users(admin_token)

    require(
        users.get("release-admin") == "admin",
        "Bootstrap administrator is unavailable.",
    )

    if "release-setup" in users:
        require(
            users["release-setup"] == "admin",
            "Unexpected setup account role.",
        )

        client.delete_setup(admin_token)

    remaining = client.users(admin_token)

    require(
        "release-setup" not in remaining,
        "Temporary administrator still exists.",
    )

    status, _ = client.request(
        "POST",
        "/api/auth/login",
        {
            "username": "release-setup",
            "password": accounts["release-setup"]["password"],
        },
    )

    require(
        status == 401,
        f"Retired administrator login returned HTTP {status}",
    )

    return {
        "setup_account_removed": True,
        "retired_login_status": status,
        "bootstrap_admin_preserved": True,
        "session_revocation_verified": False,
        "signing_key_rotation_required": True,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument(
        "action",
        choices=("provision", "verify", "retire-setup"),
    )

    parser.add_argument("--run-dir", required=True, type=Path)
    parser.add_argument("--confirm-run")

    args = parser.parse_args()
    directory = args.run_dir.resolve()

    try:
        metadata = load_run(directory)

        if args.action != "verify":
            require(
                args.confirm_run == metadata["run_id"],
                "Explicit matching run confirmation is required.",
            )

        client, token = connect(directory)

        if args.action == "provision":
            accounts = provision(directory, client, token)
        else:
            accounts = json.loads(
                read_private(directory / "accounts.json")
            )

        if args.action == "retire-setup":
            require(
                not setup_retirement_started(directory),
                "Retirement already initiated; inspect private journals.",
            )

            begin_setup_retirement(directory, metadata["run_id"])
            report = retire_setup(client, token, accounts)
        else:
            report = {
                "checks": verify_permissions(
                    client, token, accounts, directory
                ),
            }

        report["run_id"] = metadata["run_id"]
        report["credentials_included"] = False

        print(json.dumps(report, indent=2))

    except (ValueError, KeyError, TypeError, OSError):
        parser.exit(
            1,
            "Account operation stopped. "
            "Inspect private configuration and lifecycle journals.\n",
        )


if __name__ == "__main__":
    main()
