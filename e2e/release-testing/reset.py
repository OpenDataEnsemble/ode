#!/usr/bin/env python3
"""Rehearse a protected reset between two isolated test runs."""

import argparse
import json
import time
import uuid
from pathlib import Path

from accounts import connect
from configure import write_private
from manage import (
    inspect_resource,
    load_run,
    read_private,
    require,
    verify_resources,
)
from seed import (
    binary_request,
    digest,
    load_fixture,
    manifest,
    pull,
    replay_records,
    seed,
)


def verify_pair(target, control):
    """Require independent containers, volumes and local endpoints."""
    require(
        target.resolve() != control.resolve(),
        "Target and control directories must differ.",
    )

    a = load_run(target)
    b = load_run(control)

    for key in ("run_id", "project", "endpoint"):
        require(
            a[key] != b[key],
            f"Run isolation mismatch: {key}",
        )

    resource_ids = []
    volume_names = []

    for metadata in (a, b):
        resources = verify_resources(metadata)

        require(
            all(item["running"] for item in resources.values()),
            "Both environments must be running.",
        )

        project = metadata["project"]

        for service, item in resources.items():
            resource_ids.append(item["id"])

            container = inspect_resource(
                "container",
                f"{project}_{service}_1",
            )

            mounts = container["Mounts"]

            require(
                len(mounts) == 1
                and mounts[0]["Type"] == "volume",
                "Unexpected container storage configuration.",
            )

            volume_names.append(mounts[0]["Name"])

            require(
                not container["HostConfig"].get("Privileged"),
                "Privileged containers are not supported.",
            )

    require(
        len(resource_ids) == len(set(resource_ids)) == 4,
        "Container identities overlap.",
    )

    require(
        len(volume_names) == len(set(volume_names)) == 4,
        "Persistent volumes overlap.",
    )

    return a, b


def snapshot(directory, generation, originals):
    """Capture observations, original hashes and account inventory."""
    metadata = load_run(directory)
    client, token = connect(directory)

    client_id = str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"ode-release:{metadata['run_id']}",
        )
    )

    pulled = pull(
        client, token, client_id, generation
    )

    attached = manifest(
        client, token, client_id, generation
    )

    records = pulled["records"]
    operations = attached["operations"]

    require(
        records is None or isinstance(records, list),
        "Unexpected observation response.",
    )

    require(
        operations is None or isinstance(operations, list),
        "Unexpected attachment response.",
    )

    records = records or []
    operations = operations or []

    ids = [record["observation_id"] for record in records]

    require(
        len(ids) == len(set(ids)),
        "Duplicate observation identities.",
    )

    require(
        len(operations) == len(originals)
        and {
            operation["attachment_id"]
            for operation in operations
            if operation["operation"] == "download"
        } == set(originals),
        "Attachment manifest differs from expected inventory.",
    )

    verified = {}

    for reference, original in originals.items():
        status, content = binary_request(
            client,
            "GET",
            f"/api/attachments/{reference}?original=true",
            token,
            generation,
        )

        require(
            status == 200
            and len(content) == original["bytes"]
            and digest(content) == original["sha256"],
            "Original attachment verification failed.",
        )

        verified[reference] = {
            "bytes": len(content),
            "sha256": digest(content),
        }

    status, stats = client.request(
        "GET",
        "/api/stats/observations",
        token=token,
    )

    require(
        status == 200
        and stats["totalCount"] == len(records),
        "Observation statistics mismatch.",
    )

    status, bundles = client.request(
        "GET",
        "/api/app-bundle/versions",
        token=token,
    )

    require(
        status == 200,
        "Unable to verify bundle inventory.",
    )

    return {
        "run_id": metadata["run_id"],
        "generation": generation,
        "current_version": pulled["current_version"],
        "records": sorted(
            records,
            key=lambda record: record["observation_id"],
        ),
        "attachments": verified,
        "users": client.users(token),
        "bundles": bundles,
        "observation_count": len(records),
    }


def stable_records(snapshot_data):
    """Compare authored content independently of sync metadata."""
    fields = (
        "observation_id",
        "form_type",
        "form_version",
        "data",
        "deleted",
    )

    return [
        {field: record[field] for field in fields}
        for record in snapshot_data["records"]
    ]


def verify_expected(snapshot_data, records, originals):
    expected = {
        "records": sorted(
            records,
            key=lambda record: record["observation_id"],
        )
    }

    require(
        stable_records(snapshot_data) == stable_records(expected),
        "Stored observations differ from the validated fixture.",
    )

    require(
        snapshot_data["attachments"] == {
            reference: {
                "bytes": original["bytes"],
                "sha256": original["sha256"],
            }
            for reference, original in originals.items()
        },
        "Stored attachments differ from the validated fixture.",
    )


def reset_attempt_exists(path):
    """Treat existing reset journals and dangling symlinks as attempts."""
    return path.exists() or path.is_symlink()


def rehearse(target, control, fixture, generation, confirm_run):
    target_metadata, control_metadata = verify_pair(
        target, control
    )

    require(
        target_metadata["run_id"] == confirm_run,
        "Explicit target confirmation does not match.",
    )

    require(
        generation >= 1,
        "Invalid repository generation.",
    )

    next_generation = generation + 1

    target_records, target_originals = replay_records(
        target,
        target_metadata,
        load_fixture(fixture, "A"),
        "A",
        next_generation,
        generation,
    )

    control_records, control_originals = replay_records(
        control,
        control_metadata,
        load_fixture(fixture, "B"),
        "B",
        next_generation,
        generation,
    )

    require(
        not (
            set(target_originals) & set(control_originals)
        ),
        "Fixture attachment identities overlap.",
    )

    require(
        not (
            {record["observation_id"] for record in target_records}
            & {
                record["observation_id"]
                for record in control_records
            }
        ),
        "Fixture observation identities overlap.",
    )

    before = snapshot(
        target, generation, target_originals
    )

    control_before = snapshot(
        control, generation, control_originals
    )

    verify_expected(
        before, target_records, target_originals
    )

    verify_expected(
        control_before, control_records, control_originals
    )

    require(
        before["observation_count"] == 5
        and control_before["observation_count"] == 5,
        "Both runs must contain the expected synthetic fixtures.",
    )

    require(
        not (
            target / f"seed-generation-{next_generation}.json"
        ).exists(),
        "Destination seed journal already exists.",
    )

    attempt = target / f"reset-attempt-{generation}.json"

    require(
        not reset_attempt_exists(attempt),
        "A reset was already attempted for this generation.",
    )

    client, token = connect(target)

    require(
        client.endpoint == target_metadata["endpoint"],
        "Reset endpoint mismatch.",
    )

    verify_pair(target, control)

    write_private(
        attempt,
        json.dumps({
            "target": target_metadata["run_id"],
            "control": control_metadata["run_id"],
            "source_generation": generation,
            "expected_generation": next_generation,
            "target_before": before,
            "control_before": control_before,
        }, indent=2) + "\n",
    )

    started = time.monotonic()

    # Never retry this request automatically. A failed response
    # may follow a committed database reset.
    status, response = client.request(
        "POST",
        "/api/admin/repository/reset",
        {"confirm": "RESET_REPOSITORY"},
        token,
    )

    reset_seconds = round(time.monotonic() - started, 3)

    require(
        status == 200
        and isinstance(response, dict)
        and response.get("repository_generation")
        == next_generation,
        f"Reset outcome requires investigation: HTTP {status}. "
        "Do not retry automatically.",
    )

    empty = snapshot(target, next_generation, {})

    require(
        empty["observation_count"] == 0
        and empty["current_version"] == 1,
        "Reset did not produce an empty repository.",
    )

    require(
        empty["users"] == before["users"]
        and empty["bundles"] == before["bundles"],
        "Reset unexpectedly changed accounts or bundles.",
    )

    for reference in target_originals:
        status, _ = binary_request(
            client,
            "GET",
            f"/api/attachments/{reference}?original=true",
            token,
            next_generation,
        )

        require(
            status == 404,
            f"Reset attachment remains accessible: HTTP {status}",
        )

    control_after_reset = snapshot(
        control, generation, control_originals
    )

    require(
        control_after_reset == control_before,
        "Control environment changed during target reset.",
    )

    write_private(
        target / f"reset-empty-{next_generation}.json",
        json.dumps({
            "target": empty,
            "control_unchanged": True,
            "reset_seconds": reset_seconds,
        }, indent=2) + "\n",
    )

    restore_started = time.monotonic()

    seed(
        target,
        fixture,
        "A",
        next_generation,
        generation,
    )

    restore_seconds = round(
        time.monotonic() - restore_started, 3
    )

    restored = snapshot(
        target, next_generation, target_originals
    )

    verify_expected(
        restored, target_records, target_originals
    )

    require(
        stable_records(restored) == stable_records(before)
        and restored["attachments"] == before["attachments"]
        and restored["users"] == before["users"]
        and restored["bundles"] == before["bundles"],
        "Restored fixture differs from the original.",
    )

    control_final = snapshot(
        control, generation, control_originals
    )

    require(
        control_final == control_before,
        "Control environment changed during fixture replay.",
    )

    verify_pair(target, control)

    report = {
        "target": target_metadata["run_id"],
        "control": control_metadata["run_id"],
        "source_generation": generation,
        "restored_generation": next_generation,
        "control_generation": generation,
        "target_observations_before": before["observation_count"],
        "target_observations_after_reset": empty["observation_count"],
        "target_observations_restored": restored["observation_count"],
        "restored_original_hashes": len(restored["attachments"]),
        "control_observations": control_final["observation_count"],
        "control_original_hashes": len(control_final["attachments"]),
        "observation_identities_preserved": True,
        "attachment_identities_preserved": True,
        "accounts_preserved": True,
        "bundle_inventory_preserved": True,
        "control_unchanged_after_reset": True,
        "control_unchanged_after_restore": True,
        "reset_seconds": reset_seconds,
        "restore_seconds": restore_seconds,
        "physical_device_test": False,
        "credentials_included": False,
    }

    write_private(
        target / f"reset-complete-{next_generation}.json",
        json.dumps(report, indent=2) + "\n",
    )

    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument("--target", required=True, type=Path)
    parser.add_argument("--control", required=True, type=Path)
    parser.add_argument("--fixture", required=True, type=Path)
    parser.add_argument("--generation", required=True, type=int)
    parser.add_argument("--confirm-run", required=True)

    args = parser.parse_args()

    try:
        report = rehearse(
            args.target.resolve(),
            args.control.resolve(),
            args.fixture.resolve(),
            args.generation,
            args.confirm_run,
        )

        print(json.dumps(report, indent=2))

    except (ValueError, KeyError, TypeError, OSError):
        parser.exit(
            1,
            "Reset rehearsal stopped. Inspect private run "
            "journals before attempting recovery.\n",
        )


if __name__ == "__main__":
    main()
