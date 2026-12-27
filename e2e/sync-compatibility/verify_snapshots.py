"""Verify observation and original attachment preservation."""

import argparse
import hashlib
import json
import re
from pathlib import Path


EXPECTED_KEYS = {
    f"{profile}{number:02d}"
    for profile in ("A", "B")
    for number in range(1, 6)
}

ORIGINAL_KINDS = {
    "02": "photo",
    "03": "audio",
    "04": "signature",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def load_snapshot(directory):
    """Read a captured snapshot and verify its stored original files."""
    directory = Path(directory)

    manifest = json.loads(
        (directory / "sample.json").read_text()
    )

    require(
        manifest["version"] == 1,
        "Unsupported fixture version.",
    )

    require(
        manifest["counts"] == {"A": 5, "B": 5},
        "Unexpected profile counts.",
    )

    records = manifest["records"]

    require(
        isinstance(records, list),
        "Expected an observation list.",
    )

    require(
        len(records) == 10,
        "Expected exactly ten observations.",
    )

    indexed = {}
    identifiers = set()
    references = set()
    filenames = set()

    for row in records:
        require(
            isinstance(row, dict),
            "Invalid observation record.",
        )

        key = row["key"]

        require(
            key in EXPECTED_KEYS and key not in indexed,
            "Unexpected or duplicate fixture key.",
        )

        require(
            row["profile"] == key[0],
            f"{key}: incorrect profile.",
        )

        require(
            row["name"] == f"Site {key[1:]}",
            f"{key}: incorrect site name.",
        )

        for field in ("id", "revision", "formVersion"):
            require(
                isinstance(row.get(field), (str, int))
                and not isinstance(row[field], bool)
                and str(row[field]).strip(),
                f"{key}: missing {field}.",
            )

        require(
            type(row.get("value")) is int,
            f"{key}: invalid observation value.",
        )

        identifier = row["id"]

        require(
            isinstance(identifier, str)
            and identifier not in identifiers,
            f"{key}: invalid or duplicate observation ID.",
        )

        identifiers.add(identifier)

        original = row.get("original")
        expected_kind = ORIGINAL_KINDS.get(key[1:])

        if expected_kind is None:
            require(
                original is None,
                f"{key}: unexpected original attachment.",
            )
        else:
            require(
                isinstance(original, dict)
                and original.get("kind") == expected_kind,
                f"{key}: missing or incorrect attachment kind.",
            )

            reference = original.get("reference")
            filename = original.get("file")
            digest = original.get("sha256")

            require(
                isinstance(reference, str)
                and reference.strip()
                and reference not in references,
                f"{key}: invalid or duplicate reference.",
            )

            require(
                isinstance(filename, str)
                and re.fullmatch(
                    r"[A-Za-z0-9_-]+\.[A-Za-z0-9]+",
                    filename,
                )
                and filename not in filenames,
                f"{key}: invalid or duplicate filename.",
            )

            require(
                isinstance(digest, str)
                and re.fullmatch(r"[a-f0-9]{64}", digest),
                f"{key}: invalid SHA-256 digest.",
            )

            path = directory / "originals" / filename

            require(
                path.is_file() and not path.is_symlink(),
                f"{key}: original file missing.",
            )

            content = path.read_bytes()

            require(
                type(original.get("bytes")) is int
                and len(content) > 0
                and len(content) == original["bytes"],
                f"{key}: original byte count mismatch.",
            )

            require(
                hashlib.sha256(content).hexdigest() == digest,
                f"{key}: original hash mismatch.",
            )

            references.add(reference)
            filenames.add(filename)

        indexed[key] = row

    require(
        set(indexed) == EXPECTED_KEYS,
        "Fixture keys are incomplete.",
    )

    require(
        len(references) == 6,
        "Expected six original attachment references.",
    )

    require(
        {path.name for path in
         (directory / "originals").iterdir()} == filenames,
        "Unexpected or missing original files.",
    )

    return indexed


def verify_round_trip(before, desktop, edited_desktop, mobile, export):
    """Verify the intended Desktop edit and all preserved records."""
    directories = [
        Path(path).resolve()
        for path in (before, desktop, edited_desktop, mobile, export)
    ]

    require(
        len(set(directories)) == len(directories),
        "Each stage requires a separate snapshot directory.",
    )

    baseline = load_snapshot(before)
    desktop_records = load_snapshot(desktop)
    edited_records = load_snapshot(edited_desktop)
    mobile_records = load_snapshot(mobile)
    export_records = load_snapshot(export)

    for key, row in baseline.items():
        expected_value = int(key[1:])

        if key.startswith("B"):
            expected_value += 10

        require(
            row["value"] == expected_value,
            f"{key}: incorrect baseline value.",
        )

    require(
        desktop_records == baseline,
        "Initial Desktop pull changed the baseline.",
    )

    expected = {
        key: dict(row)
        for key, row in baseline.items()
    }

    edited = edited_records["A01"]

    require(
        edited["value"] == 101,
        "Expected A01 Desktop edit was not captured.",
    )

    require(
        edited["revision"] != baseline["A01"]["revision"],
        "A01 revision did not change.",
    )

    expected["A01"]["value"] = 101
    expected["A01"]["revision"] = edited["revision"]

    require(
        edited_records == expected,
        "Desktop edit changed unexpected records.",
    )

    require(
        mobile_records == expected,
        "Mobile return pull changed unexpected records.",
    )

    require(
        export_records == expected,
        "Export snapshot differs from returned records.",
    )

    return {
        "observations_verified": 10,
        "profiles_verified": 2,
        "original_attachments_verified": 6,
        "edited_observation": "A01",
        "revision_change_verified": True,
        "revision_order_verified": False,
        "snapshot_integrity_verified": True,
        "release_acceptance_verified": False,
    }


def main():
    parser = argparse.ArgumentParser(
        description=__doc__,
    )

    for name in (
        "before", "desktop", "edited_desktop", "mobile", "export"
    ):
        parser.add_argument(name, type=Path)

    args = parser.parse_args()

    try:
        result = verify_round_trip(
            args.before,
            args.desktop,
            args.edited_desktop,
            args.mobile,
            args.export,
        )
    except (ValueError, KeyError, TypeError, OSError) as error:
        parser.exit(1, f"Verification failed: {error}\n")

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
