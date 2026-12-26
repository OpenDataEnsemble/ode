#!/usr/bin/env python3
"""Seed an isolated release-test run through the Synkronus API."""

import argparse
import hashlib
import json
import mimetypes
import re
import secrets
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

from accounts import OPENER, connect
from configure import write_private
from manage import load_run, read_private, require


FORM_TYPE = "release-test-observation"
FORM_VERSION = "1.0.0"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def load_fixture(directory, profile):
    """Validate the shared fixture and its original attachment bytes."""
    sample = json.loads(
        (directory / "sample.json").read_text()
    )

    require(
        sample["version"] == 1
        and sample["counts"] == {"A": 5, "B": 5},
        "Unsupported fixture version or counts.",
    )

    rows = sample["records"]

    expected_keys = {
        f"{letter}{index:02d}"
        for letter in ("A", "B")
        for index in range(1, 6)
    }

    require(
        len(rows) == 10
        and {row["key"] for row in rows} == expected_keys,
        "Unexpected fixture record inventory.",
    )

    selected = []

    for row in rows:
        require(
            row["profile"] == row["key"][0],
            "Fixture profile mismatch.",
        )

        if row.get("original"):
            original = row["original"]
            filename = original["file"]

            require(
                re.fullmatch(
                    r"[A-Za-z0-9_-]+\.[A-Za-z0-9]+",
                    filename,
                ),
                "Invalid attachment filename.",
            )

            path = directory / "originals" / filename

            require(
                path.is_file() and not path.is_symlink(),
                "Invalid original attachment.",
            )

            content = path.read_bytes()

            require(
                len(content) == original["bytes"]
                and digest(content) == original["sha256"],
                f"Attachment integrity failure: {filename}",
            )

        if row["profile"] == profile:
            selected.append(row)

    require(
        len(selected) == 5
        and sum(bool(row.get("original")) for row in selected) == 3,
        "Unexpected profile inventory.",
    )

    return selected


def binary_request(client, method, path, token,
                   generation, data=None, content_type=None):
    """Transfer attachment bytes without following redirects."""
    headers = {
        "Authorization": f"Bearer {token}",
        "X-ODE-Version": client.version,
        "X-Repository-Generation": str(generation),
    }

    if content_type:
        headers["Content-Type"] = content_type

    request = urllib.request.Request(
        client.endpoint + path,
        data=data,
        headers=headers,
        method=method,
    )

    try:
        with OPENER.open(request, timeout=30) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, b""


def upload(client, token, generation, reference, path):
    """Upload an original file using the multipart attachment API."""
    boundary = secrets.token_hex(24)
    content = path.read_bytes()

    mime = (
        mimetypes.guess_type(path.name)[0]
        or "application/octet-stream"
    )

    prefix = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; '
        f'filename="{path.name}"\r\n'
        f"Content-Type: {mime}\r\n\r\n"
    ).encode()

    payload = (
        prefix
        + content
        + f"\r\n--{boundary}--\r\n".encode()
    )

    status, _ = binary_request(
        client,
        "PUT",
        f"/api/attachments/{reference}",
        token,
        generation,
        payload,
        f"multipart/form-data; boundary={boundary}",
    )

    require(
        status == 200,
        f"Attachment upload failed: HTTP {status}",
    )


def pull(client, token, client_id, generation):
    """Retrieve the complete small fixture from the server."""
    status, body = client.request(
        "POST",
        "/api/sync/pull",
        {
            "client_id": client_id,
            "repository_generation": generation,
        },
        token,
    )

    require(
        status == 200 and isinstance(body, dict),
        f"Sync pull failed: HTTP {status}",
    )

    require(
        body["repository_generation"] == generation,
        "Repository generation mismatch.",
    )

    require(
        not body.get("has_more", False),
        "Unexpected paginated fixture response.",
    )

    return body


def manifest(client, token, client_id, generation):
    status, body = client.request(
        "POST",
        "/api/attachments/manifest",
        {
            "client_id": client_id,
            "since_version": 0,
            "repository_generation": generation,
        },
        token,
    )

    require(
        status == 200 and isinstance(body, dict),
        f"Attachment manifest failed: HTTP {status}",
    )

    require(
        body["repository_generation"] == generation,
        "Attachment repository generation mismatch.",
    )

    return body


def replay_records(directory, metadata, rows, profile,
                   generation, source_generation):
    """Recover the original synthetic identities from a private journal."""
    require(
        1 <= source_generation < generation,
        "Replay requires an earlier repository generation.",
    )

    journal = json.loads(
        read_private(
            directory / f"seed-generation-{source_generation}.json"
        )
    )

    require(
        journal["run_id"] == metadata["run_id"]
        and journal["profile"] == profile
        and journal["generation"] == source_generation,
        "Replay journal identity mismatch.",
    )

    records = journal["records"]
    originals = journal["originals"]

    require(
        isinstance(records, list)
        and len(records) == 5
        and isinstance(originals, dict)
        and len(originals) == 3,
        "Invalid replay journal inventory.",
    )

    fixture_rows = {row["key"]: row for row in rows}

    require(
        {record["data"]["key"] for record in records}
        == set(fixture_rows),
        "Replay fixture keys do not match.",
    )

    ids = [record["observation_id"] for record in records]

    require(
        len(set(ids)) == 5,
        "Duplicate observation identities in replay journal.",
    )

    for observation_id in ids:
        require(
            str(uuid.UUID(observation_id)) == observation_id,
            "Invalid observation identity.",
        )

    expected_references = set()

    client_id = str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"ode-release:{metadata['run_id']}",
        )
    )

    for record in records:
        row = fixture_rows[record["data"]["key"]]

        expected_data = {
            key: row[key]
            for key in (
                "key", "profile", "device", "name", "value"
            )
        }

        if row.get("gps"):
            expected_data["gps"] = row["gps"]

        if row.get("original"):
            original = row["original"]
            reference = record["data"][original["kind"]]

            suffix = Path(original["file"]).suffix

            require(
                reference.endswith(suffix)
                and str(uuid.UUID(reference[:-len(suffix)]))
                == reference[:-len(suffix)],
                "Invalid replay attachment reference.",
            )

            require(
                reference not in expected_references,
                "Duplicate replay attachment reference.",
            )

            expected_references.add(reference)

            require(
                originals.get(reference) == {
                    "key": row["key"],
                    "file": original["file"],
                    "bytes": original["bytes"],
                    "sha256": original["sha256"],
                },
                "Replay attachment metadata mismatch.",
            )

            expected_data[original["kind"]] = reference

        require(
            record["data"] == expected_data
            and record["form_type"] == FORM_TYPE
            and record["form_version"] == FORM_VERSION
            and record["deleted"] is False
            and record["author"] == f"release-field-{profile.lower()}"
            and record["device_id"] == client_id,
            "Replay observation content mismatch.",
        )

    require(
        set(originals) == expected_references,
        "Unexpected replay attachment inventory.",
    )

    return records, originals


def seed(directory, fixture, profile, generation,
         source_generation=None):
    metadata = load_run(directory)

    client, admin_token = connect(directory)

    accounts = json.loads(
        read_private(directory / "accounts.json")
    )

    username = f"release-field-{profile.lower()}"

    token = client.login(
        username,
        accounts[username]["password"],
    )

    rows = load_fixture(fixture, profile)

    client_id = str(
        uuid.uuid5(
            uuid.NAMESPACE_URL,
            f"ode-release:{metadata['run_id']}",
        )
    )

    before = pull(
        client, token, client_id, generation
    )

    attachments_before = manifest(
        client, token, client_id, generation
    )

    require(
        before["records"] in (None, [])
        and attachments_before["operations"] in (None, []),
        "Seeding requires an empty repository.",
    )

    status, stats = client.request(
        "GET",
        "/api/stats/observations",
        token=admin_token,
    )

    require(
        status == 200 and stats["totalCount"] == 0,
        "Observation statistics are not empty.",
    )

    if source_generation is None:
        timestamp = datetime.now(
            timezone.utc
        ).isoformat().replace("+00:00", "Z")

        records = []
        originals = {}

        for row in rows:
            observation_id = str(uuid.uuid4())

            data = {
                "key": row["key"],
                "profile": row["profile"],
                "device": row["device"],
                "name": row["name"],
                "value": row["value"],
            }

            if row.get("gps"):
                data["gps"] = row["gps"]

            if row.get("original"):
                original = row["original"]

                suffix = Path(original["file"]).suffix
                reference = f"{uuid.uuid4()}{suffix}"

                data[original["kind"]] = reference

                originals[reference] = {
                    "key": row["key"],
                    "file": original["file"],
                    "bytes": original["bytes"],
                    "sha256": original["sha256"],
                }

            records.append({
                "observation_id": observation_id,
                "form_type": FORM_TYPE,
                "form_version": FORM_VERSION,
                "data": data,
                "created_at": timestamp,
                "updated_at": timestamp,
                "deleted": False,
                "author": username,
                "device_id": client_id,
            })
    else:
        records, originals = replay_records(
            directory, metadata, rows, profile,
            generation, source_generation,
        )

    # Persist the expected mapping before making changes.
    # A partial failure must not silently generate duplicate IDs.
    journal = directory / f"seed-generation-{generation}.json"

    require(
        not journal.exists(),
        "A seed journal already exists for this generation.",
    )

    write_private(
        journal,
        json.dumps({
            "run_id": metadata["run_id"],
            "profile": profile,
            "generation": generation,
            "records": records,
            "originals": originals,
        }, indent=2) + "\n",
    )

    for reference, original in originals.items():
        upload(
            client,
            token,
            generation,
            reference,
            fixture / "originals" / original["file"],
        )

    status, result = client.request(
        "POST",
        "/api/sync/push",
        {
            "transmission_id": str(uuid.uuid4()),
            "client_id": client_id,
            "repository_generation": generation,
            "records": records,
        },
        token,
    )

    require(
        status == 200
        and isinstance(result, dict)
        and result["success_count"] == 5
        and not result.get("failed_records"),
        f"Observation push failed: HTTP {status}",
    )

    after = pull(
        client, token, client_id, generation
    )

    expected = {
        row["observation_id"]: row
        for row in records
    }

    actual = {
        row["observation_id"]: row
        for row in after["records"]
    }

    require(
        len(after["records"]) == 5
        and set(actual) == set(expected),
        "Observation ID or count mismatch.",
    )

    for observation_id, record in expected.items():
        stored = actual[observation_id]

        for field in (
            "form_type",
            "form_version",
            "data",
            "deleted",
        ):
            require(
                stored[field] == record[field],
                f"Stored observation mismatch: {field}",
            )

    attachment_manifest = manifest(
        client, token, client_id, generation
    )

    operations = attachment_manifest["operations"]

    require(
        len(operations) == 3
        and {
            operation["attachment_id"]
            for operation in operations
            if operation["operation"] == "download"
        } == set(originals),
        "Attachment manifest mismatch.",
    )

    verified = []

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
            f"Downloaded attachment mismatch: {reference}",
        )

        verified.append({
            "reference": reference,
            **original,
        })

    status, stats = client.request(
        "GET",
        "/api/stats/observations",
        token=admin_token,
    )

    require(
        status == 200 and stats["totalCount"] == 5,
        "Final observation count mismatch.",
    )

    return {
        "run_id": metadata["run_id"],
        "profile": profile,
        "fixture_version": 1,
        "repository_generation": generation,
        "observation_count": len(actual),
        "observation_ids": sorted(actual),
        "attachment_count": len(verified),
        "verified_attachments": verified,
        "current_version": after["current_version"],
        "physical_device_test": False,
        "credentials_included": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument("--run-dir", required=True, type=Path)
    parser.add_argument("--fixture", required=True, type=Path)
    parser.add_argument("--profile", required=True, choices=("A", "B"))
    parser.add_argument("--generation", required=True, type=int)
    parser.add_argument("--confirm-run", required=True)
    parser.add_argument("--replay-generation", type=int)

    args = parser.parse_args()

    try:
        directory = args.run_dir.resolve()
        metadata = load_run(directory)

        require(
            metadata["run_id"] == args.confirm_run,
            "Run confirmation mismatch.",
        )

        require(
            args.generation >= 1,
            "Invalid repository generation.",
        )

        report = seed(
            directory,
            args.fixture.resolve(),
            args.profile,
            args.generation,
            args.replay_generation,
        )

        print(json.dumps(report, indent=2))

    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(
            1,
            f"Fixture seeding failed: {error}\n",
        )


if __name__ == "__main__":
    main()
