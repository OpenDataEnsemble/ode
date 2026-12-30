#!/usr/bin/env python3
"""Inspect and verify an isolated Synkronus release-test run."""

import argparse
import json
import re
import stat
import subprocess
import urllib.request
from pathlib import Path

from configure import BASELINE_IMAGE, IMAGE_PATTERN, POSTGRES_IMAGE


SERVICES = ("postgres", "synkronus")
VOLUMES = ("postgres-data", "application-data")

OPENER = urllib.request.build_opener(
    urllib.request.ProxyHandler({})
)


def require(condition, message):
    """Reject invalid or inconsistent run configuration."""
    if not condition:
        raise ValueError(message)


def read_private(path):
    """Read a regular configuration file with private permissions."""
    require(
        path.is_file() and not path.is_symlink(),
        f"Invalid configuration file: {path.name}",
    )
    require(
        stat.S_IMODE(path.stat().st_mode) == 0o600,
        f"Configuration must have mode 0600: {path.name}",
    )
    return path.read_text(encoding="utf-8")


def load_run(directory):
    """Validate metadata and environment configuration together."""
    directory = directory.resolve()

    require(
        directory.is_dir()
        and stat.S_IMODE(directory.stat().st_mode) == 0o700,
        "Run directory must have mode 0700.",
    )

    metadata = json.loads(
        read_private(directory / "run.json")
    )

    environment = {}

    for line in read_private(
        directory / "run.env"
    ).splitlines():
        key, value = line.split("=", 1)
        require(
            key not in environment,
            "Duplicate environment variable.",
        )
        environment[key] = value

    run_id = metadata["run_id"]

    require(
        re.fullmatch(r"[a-z0-9][a-z0-9-]{0,31}", run_id),
        "Invalid run ID.",
    )

    project = f"ode-release-{run_id}"

    require(
        metadata["project"] == project
        and environment["COMPOSE_PROJECT_NAME"] == project,
        "Compose project identity mismatch.",
    )

    port = int(environment["HOST_PORT"])

    require(
        1024 <= port <= 65535,
        "Invalid host port.",
    )

    require(
        metadata["endpoint"] == f"http://127.0.0.1:{port}",
        "Endpoint does not match the local run.",
    )

    image = metadata["synkronus_image"]

    require(
        IMAGE_PATTERN.fullmatch(image)
        and environment["SYNKRONUS_IMAGE"] == image,
        "Synkronus image mismatch.",
    )

    require(
        metadata["channel"] in ("baseline", "candidate"),
        "Invalid release channel.",
    )

    require(
        (metadata["channel"] == "baseline")
        == (image == BASELINE_IMAGE),
        "Image does not match the release channel.",
    )

    require(
        metadata["postgres_image"] == POSTGRES_IMAGE
        and environment["POSTGRES_IMAGE"] == POSTGRES_IMAGE,
        "PostgreSQL image mismatch.",
    )

    for key, length in (
        ("DB_PASSWORD", 48),
        ("JWT_SECRET", 64),
        ("ADMIN_PASSWORD", 48),
    ):
        require(
            re.fullmatch(
                rf"[a-f0-9]{{{length}}}",
                environment[key],
            ),
            f"Invalid generated credential: {key}",
        )

    return metadata


def inspect_resource(kind, name):
    """Inspect one explicitly named Podman resource."""
    result = subprocess.run(
        ["podman", kind, "inspect", name],
        capture_output=True,
        text=True,
        check=False,
        timeout=30,
    )

    require(
        result.returncode == 0,
        f"Unable to inspect {kind}: {name}",
    )

    resources = json.loads(result.stdout)

    require(
        len(resources) == 1,
        f"Unexpected inspection result: {name}",
    )

    return resources[0]


def verify_owner(labels, project):
    """Require the expected Compose project ownership label."""
    require(
        isinstance(labels, dict)
        and labels.get("com.docker.compose.project") == project,
        "Resource ownership does not match the selected run.",
    )


def verify_resources(metadata):
    """Verify container and persistent volume ownership."""
    project = metadata["project"]
    containers = {}

    for service in SERVICES:
        name = f"{project}_{service}_1"
        resource = inspect_resource("container", name)
        labels = resource["Config"]["Labels"]

        verify_owner(labels, project)

        require(
            labels.get("com.docker.compose.service") == service,
            f"Unexpected service identity: {service}",
        )

        expected_image = metadata[
            "postgres_image"
            if service == "postgres"
            else "synkronus_image"
        ]

        expected_id = inspect_resource(
            "image", expected_image
        )["Id"]

        require(
            resource["Image"].removeprefix("sha256:")
            == expected_id.removeprefix("sha256:"),
            f"Unexpected container image: {service}",
        )

        expected_volume = (
            "postgres-data"
            if service == "postgres"
            else "application-data"
        )

        destination = (
            "/var/lib/postgresql/data"
            if service == "postgres"
            else "/app/data"
        )

        mounts = [
            mount for mount in resource["Mounts"]
            if mount["Destination"] == destination
        ]

        require(
            len(mounts) == 1
            and mounts[0]["Type"] == "volume"
            and mounts[0]["Name"]
            == f"{project}_{expected_volume}",
            f"Unexpected storage mount: {service}",
        )

        if service == "synkronus":
            bindings = resource["HostConfig"][
                "PortBindings"
            ].get("8080/tcp", [])

            port = metadata["endpoint"].rsplit(":", 1)[1]

            require(
                len(bindings) == 1
                and bindings[0]["HostIp"] == "127.0.0.1"
                and bindings[0]["HostPort"] == port,
                "Unexpected server port binding.",
            )

        containers[service] = {
            "id": resource["Id"],
            "running": resource["State"]["Running"],
        }

    for volume in VOLUMES:
        resource = inspect_resource(
            "volume", f"{project}_{volume}"
        )
        verify_owner(resource["Labels"], project)

    return containers


def verify_health(metadata):
    """Check the selected local endpoint without credentials."""
    request = urllib.request.Request(
        metadata["endpoint"] + "/health",
        headers={"Accept": "application/json"},
    )

    with OPENER.open(request, timeout=10) as response:
        health = json.load(response)

    require(
        health.get("status") == "ok",
        "Server health check failed.",
    )

    if metadata["channel"] == "baseline":
        require(
            health.get("version") in ("v1.4.0", "1.4.0"),
            "Unexpected baseline server version.",
        )

    return {
        "status": health["status"],
        "version": health.get("version"),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("status", "verify"))
    parser.add_argument("--run-dir", required=True, type=Path)
    args = parser.parse_args()

    try:
        metadata = load_run(args.run_dir)
        containers = verify_resources(metadata)

        report = {
            "run_id": metadata["run_id"],
            "project": metadata["project"],
            "channel": metadata["channel"],
            "endpoint": metadata["endpoint"],
            "synkronus_image": metadata["synkronus_image"],
            "containers": containers,
        }

        if args.action == "verify":
            require(
                all(
                    container["running"]
                    for container in containers.values()
                ),
                "Not all run containers are running.",
            )
            report["health"] = verify_health(metadata)

        print(json.dumps(report, indent=2))

    except (
        ValueError,
        KeyError,
        TypeError,
        OSError,
        subprocess.SubprocessError,
    ) as error:
        parser.exit(1, f"Run verification failed: {error}\n")


if __name__ == "__main__":
    main()
