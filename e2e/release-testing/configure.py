#!/usr/bin/env python3
"""Create private configuration for an isolated release-test run."""

import argparse
import json
import re
import secrets
from pathlib import Path


BASELINE_IMAGE = (
    "ghcr.io/opendataensemble/synkronus@sha256:"
    "46ab716670d1ebb38e5c5612fdb5203339"
    "bb0b1df4f900e495175f771adadf18"
)

POSTGRES_IMAGE = (
    "docker.io/library/postgres@sha256:"
    "00bac32e99d4924150fa2a55aa5ae7ef0"
    "cea493b04f9484af55219ca20152a57"
)

RUN_ID_PATTERN = re.compile(r"[a-z0-9][a-z0-9-]{0,31}")
IMAGE_PATTERN = re.compile(
    r"ghcr\.io/opendataensemble/synkronus@sha256:[a-f0-9]{64}"
)


def write_private(path: Path, content: str) -> None:
    """Create a private file without overwriting existing configuration."""
    import os

    descriptor = os.open(
        path,
        os.O_WRONLY | os.O_CREAT | os.O_EXCL,
        0o600,
    )
    with os.fdopen(descriptor, "w", encoding="utf-8") as handle:
        handle.write(content)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--port", required=True, type=int)
    parser.add_argument("--channel", choices=("baseline", "candidate"),
                        required=True)
    parser.add_argument("--image")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()

    if not RUN_ID_PATTERN.fullmatch(args.run_id):
        parser.error("Run ID must contain 1-32 lowercase letters, digits or hyphens.")

    if not 1024 <= args.port <= 65535:
        parser.error("Port must be between 1024 and 65535.")

    if args.channel == "baseline":
        if args.image and args.image != BASELINE_IMAGE:
            parser.error("Baseline must use the pinned 1.4.0 image.")
        image = BASELINE_IMAGE
    else:
        if not args.image or not IMAGE_PATTERN.fullmatch(args.image):
            parser.error("Candidate requires an explicit Synkronus image digest.")
        if args.image == BASELINE_IMAGE:
            parser.error("Candidate must not reuse the baseline image.")
        image = args.image

    output = args.output.expanduser().resolve()
    repository = Path(__file__).resolve().parents[2]

    if output == repository or repository in output.parents:
        parser.error("Private configuration must be outside the repository.")

    output.mkdir(mode=0o700, parents=True, exist_ok=False)

    project = f"ode-release-{args.run_id}"

    variables = {
        "COMPOSE_PROJECT_NAME": project,
        "POSTGRES_IMAGE": POSTGRES_IMAGE,
        "SYNKRONUS_IMAGE": image,
        "HOST_PORT": str(args.port),
        "DB_PASSWORD": secrets.token_hex(24),
        "JWT_SECRET": secrets.token_hex(32),
        "ADMIN_PASSWORD": secrets.token_hex(24),
    }

    write_private(
        output / "run.env",
        "".join(f"{key}={value}\n" for key, value in variables.items()),
    )

    metadata = {
        "run_id": args.run_id,
        "project": project,
        "channel": args.channel,
        "endpoint": f"http://127.0.0.1:{args.port}",
        "synkronus_image": image,
        "postgres_image": POSTGRES_IMAGE,
        "fixture_version": None,
        "portal_version": None,
        "bundle_version": None,
        "state": "configured",
    }

    write_private(
        output / "run.json",
        json.dumps(metadata, indent=2) + "\n",
    )

    print(f"Configured {project}")
    print(f"Endpoint: {metadata['endpoint']}")
    print(f"Private configuration: {output}")


if __name__ == "__main__":
    main()
