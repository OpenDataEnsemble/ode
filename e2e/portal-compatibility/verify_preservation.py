"""Verify synthetic release-test evidence across bundle changes."""

import argparse
import io
import json
import zipfile
from pathlib import Path


RECORD_FIELDS = (
    "observation_id",
    "form_type",
    "form_version",
    "data",
    "deleted",
)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def same_json_value(left, right):
    """Ignore object key order but preserve JSON types, including booleans."""
    return json.dumps(left, sort_keys=True) == json.dumps(right, sort_keys=True)


def record_index(records):
    """Index stable observation content without sync timestamps."""
    result = {}

    for record in records:
        identifier = record["observation_id"]

        require(
            identifier not in result,
            "Duplicate observation identity.",
        )

        result[identifier] = {
            key: record[key]
            for key in RECORD_FIELDS
        }

    return result


def active_bundle(snapshot):
    versions = snapshot["bundles"]["versions"]

    active = [
        version.removesuffix(" *")
        for version in versions
        if version.endswith(" *")
    ]

    require(
        len(active) == 1,
        "Expected exactly one active bundle.",
    )

    return active[0]


def verify_snapshots(journal, before, updated, restored,
                     initial_version, updated_version):
    """Verify records, original hashes, accounts and bundle state."""
    require(
        initial_version != updated_version,
        "Bundle versions must differ.",
    )

    expected_records = record_index(journal["records"])

    expected_originals = {
        reference: {
            "bytes": details["bytes"],
            "sha256": details["sha256"],
        }
        for reference, details in journal["originals"].items()
    }

    require(expected_records, "Empty observation fixture.")
    require(expected_originals, "Empty attachment fixture.")

    stages = (
        (before, initial_version),
        (updated, updated_version),
        (restored, initial_version),
    )

    for snapshot, version in stages:
        require(
            snapshot["run_id"] == journal["run_id"]
            and snapshot["generation"] == journal["generation"],
            "Repository identity or generation changed.",
        )

        require(
            same_json_value(record_index(snapshot["records"]), expected_records),
            "Observation identities or content changed.",
        )

        require(
            snapshot["observation_count"] == len(expected_records),
            "Observation count changed.",
        )

        require(
            snapshot["attachments"] == expected_originals,
            "Original attachment inventory or hashes changed.",
        )

        require(
            snapshot["users"] == before["users"],
            "Account inventory changed.",
        )

        require(
            active_bundle(snapshot) == version,
            "Unexpected active bundle version.",
        )

    return {
        "observations_verified": len(expected_records),
        "original_attachments_verified": len(expected_originals),
        "bundle_sequence": [
            initial_version,
            updated_version,
            initial_version,
        ],
        "snapshot_preservation_verified": True,
    }


def export_type(value):
    # Synkronus writes homogeneous numeric columns as Parquet Float64.
    return float if type(value) in (int, float) else type(value)


def matches_export_value(expected, actual, column_types):
    if expected is None:
        return actual is None
    if isinstance(expected, (dict, list)):
        if not isinstance(actual, str):
            return False
        try:
            decoded = json.loads(actual)
        except ValueError:
            return False
        return same_json_value(decoded, expected)
    if len(column_types) > 1 and not isinstance(expected, str):
        # Mixed JSON types in a form column are exported as PostgreSQL text.
        return isinstance(actual, str) and actual == json.dumps(expected)
    return export_type(actual) is export_type(expected) and actual == expected


def verify_export_rows(journal, rows):
    """Verify exported observation fields and attachment ownership."""
    expected = record_index(journal["records"])
    originals = set(journal["originals"])
    seen = set()
    references = set()

    column_types = {}
    for record in expected.values():
        for key, value in record["data"].items():
            column_types.setdefault((record["form_type"], key), set()).add(
                export_type(value)
            )

    for row_number, row in enumerate(rows, start=1):
        identifier = str(row["observation_id"])

        require(
            identifier in expected,
            "Unexpected exported observation.",
        )

        require(
            identifier not in seen,
            "Duplicate exported observation.",
        )

        seen.add(identifier)
        record = expected[identifier]

        require(
            row["form_type"] == record["form_type"]
            and row["form_version"] == record["form_version"],
            "Exported form identity or version changed.",
        )

        if "profile" in record["data"]:
            require(
                row.get("data_profile") == record["data"]["profile"],
                "Exported profile marker changed.",
            )

        expected_refs = {
            value for value in record["data"].values()
            if isinstance(value, str) and value in originals
        }

        actual_refs = {
            value for value in row.values()
            if isinstance(value, str) and value in originals
        }

        require(
            actual_refs == expected_refs,
            "Exported attachment ownership changed.",
        )

        for key, value in record["data"].items():
            if isinstance(value, str) and value in originals:
                require(
                    row.get(f"data_{key}") == value,
                    "Exported attachment field changed.",
                )

        for key, value in record["data"].items():
            column = f"data_{key}"
            require(
                column in row,
                f"Exported row {row_number} is missing field {key!r}.",
            )
            require(
                matches_export_value(
                    value, row[column], column_types[(record["form_type"], key)]
                ),
                f"Exported row {row_number} changed value or type for field {key!r}.",
            )

        # A column used only by other observations must be null in this row.
        for column, value in row.items():
            if column.startswith("data_") and value is not None:
                key = column.removeprefix("data_")
                require(
                    key in record["data"],
                    f"Exported row {row_number} has unexpected field {key!r}.",
                )

        references.update(actual_refs)

    require(
        seen == set(expected),
        "Export is missing observations.",
    )

    require(
        references == originals,
        "Export is missing attachment references.",
    )

    return {
        "exported_observations_verified": len(seen),
        "exported_attachment_references_verified": len(references),
        "export_contents_verified": True,
    }


def read_parquet_export(path):
    """Read standalone Parquet or a ZIP containing Parquet tables."""
    try:
        import pyarrow.parquet as parquet
    except ImportError as error:
        raise ValueError(
            "PyArrow is required for Parquet verification."
        ) from error

    content = path.read_bytes()

    if content.startswith(b"PAR1"):
        return parquet.read_table(
            io.BytesIO(content)
        ).to_pylist()

    require(
        zipfile.is_zipfile(io.BytesIO(content)),
        "Expected Parquet or ZIP export.",
    )

    rows = []

    with zipfile.ZipFile(io.BytesIO(content)) as archive:
        members = [
            name for name in archive.namelist()
            if name.lower().endswith(".parquet")
        ]

        require(members, "ZIP contains no Parquet tables.")

        for name in members:
            table = parquet.read_table(
                io.BytesIO(archive.read(name))
            )
            rows.extend(table.to_pylist())

    return rows


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    for argument in ("journal", "before", "updated", "restored"):
        parser.add_argument(
            f"--{argument}", type=Path, required=True
        )

    parser.add_argument("--initial-version", required=True)
    parser.add_argument("--updated-version", required=True)
    parser.add_argument("--parquet", type=Path)

    args = parser.parse_args()
    journal = read_json(args.journal)

    report = verify_snapshots(
        journal,
        read_json(args.before),
        read_json(args.updated),
        read_json(args.restored),
        args.initial_version,
        args.updated_version,
    )

    if args.parquet:
        report.update(
            verify_export_rows(
                journal,
                read_parquet_export(args.parquet),
            )
        )

    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
