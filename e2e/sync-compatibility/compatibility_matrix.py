"""Validate the structure of mixed-version acceptance evidence."""

import argparse
import json
import re
from pathlib import Path


PAIRINGS = {
    "formulus-baseline-server-candidate": {
        "client": "Formulus 1.4.0",
        "server": "1.5 candidate",
        "platforms": ("Android", "iPhone"),
    },
    "formulus-candidate-server-baseline": {
        "client": "Formulus 1.5 candidate",
        "server": "1.4.0",
        "platforms": ("Android", "iPhone"),
    },
    "desktop-baseline-server-candidate": {
        "client": "Desktop 1.4.1",
        "server": "1.5 candidate",
        "platforms": ("Desktop",),
    },
    "desktop-candidate-server-baseline": {
        "client": "Desktop 1.5 candidate",
        "server": "1.4.0",
        "platforms": ("Desktop",),
    },
    "all-candidate": {
        "client": "All candidate components",
        "server": "1.5 candidate",
        "platforms": ("Android", "iPhone"),
    },
}

REQUIRED_CHECKS = (
    "clean_fixture",
    "bundle_fetch",
    "offline_collection",
    "cold_restart",
    "interrupted_transfer",
    "first_retry",
    "second_retry",
    "desktop_pull",
    "desktop_edit_and_push",
    "mobile_return_pull",
    "observation_identity",
    "profile_isolation",
    "original_attachment_integrity",
    "authored_form_versions",
    "revision_consistency",
    "conflict_warning",
    "previous_version_retention",
    "export_integrity",
)

FEATURE_CHECKS = (
    "gps_object_answers",
    "required_fields",
    "signature_gestures",
    "duration",
    "nested_records",
    "swahili",
    "offline_maps",
    "denied_permissions",
)

STATUSES = {
    "not_run",
    "blocked",
    "failed",
    "passed",
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def nonempty(value):
    return isinstance(value, str) and bool(value.strip())


def sha256(value):
    return (
        isinstance(value, str)
        and re.fullmatch(r"[a-f0-9]{64}", value) is not None
    )


def expected_rows():
    return {
        (pairing, platform)
        for pairing, definition in PAIRINGS.items()
        for platform in definition["platforms"]
    }


def create_template():
    """Create an unexecuted register without fabricated evidence."""
    rows = []

    for pairing, definition in PAIRINGS.items():
        for platform in definition["platforms"]:
            rows.append({
                "pairing": pairing,
                "client": definition["client"],
                "server": definition["server"],
                "platform": platform,
                "status": "not_run",
                "reason": "",
                "owner": "",
                "retest_condition": "",
                "upgrade_impact": "",
                "source_commit": None,
                "server_image_digest": None,
                "client_artifact_sha256": None,
                "companion_artifact_sha256": None,
                "fixture_sha256": None,
                "run_id": None,
                "physical_device": None,
                "evidence_reference": None,
                "checks": {
                    check: {
                        "status": "not_run",
                        "evidence": None,
                    }
                    for check in REQUIRED_CHECKS
                },
                "features": {
                    check: {
                        "status": "not_run",
                        "evidence": None,
                    }
                    for check in FEATURE_CHECKS
                },
            })

    return {
        "schema_version": 1,
        "issue": 1149,
        "rows": rows,
    }


def validate_checks(checks, expected, label):
    require(
        isinstance(checks, dict)
        and set(checks) == set(expected),
        f"{label}: missing or unexpected checks.",
    )

    for name, result in checks.items():
        require(
            isinstance(result, dict),
            f"{label}/{name}: invalid check.",
        )

        status = result.get("status")

        require(
            isinstance(status, str) and status in STATUSES,
            f"{label}/{name}: invalid status.",
        )

        if status == "not_run":
            require(
                result.get("evidence") is None,
                f"{label}/{name}: unexecuted check contains evidence.",
            )
        else:
            require(
                nonempty(result.get("evidence")),
                f"{label}/{name}: missing evidence.",
            )

    return {
        result["status"]
        for result in checks.values()
    }


def validate_matrix(document):
    """Validate evidence declarations without certifying execution."""
    require(
        isinstance(document, dict)
        and document.get("schema_version") == 1
        and document.get("issue") == 1149,
        "Invalid evidence register header.",
    )

    rows = document.get("rows")

    require(
        isinstance(rows, list) and bool(rows),
        "Evidence register must contain rows.",
    )

    seen = set()
    run_ids = set()

    totals = {
        status: 0
        for status in sorted(STATUSES)
    }

    for row in rows:
        require(
            isinstance(row, dict),
            "Invalid evidence row.",
        )

        pairing = row.get("pairing")
        platform = row.get("platform")
        require(
            isinstance(pairing, str)
            and isinstance(platform, str),
            "Invalid compatibility pairing or platform.",
        )

        identity = (pairing, platform)

        require(
            identity in expected_rows(),
            "Unexpected compatibility pairing or platform.",
        )

        require(
            identity not in seen,
            "Duplicate compatibility row.",
        )

        seen.add(identity)

        definition = PAIRINGS[pairing]
        label = f"{pairing}/{platform}"

        require(
            row.get("client") == definition["client"]
            and row.get("server") == definition["server"],
            f"{label}: incorrect component versions.",
        )

        status = row.get("status")

        require(
            isinstance(status, str) and status in STATUSES,
            f"{label}: invalid row status.",
        )

        check_statuses = validate_checks(
            row.get("checks"),
            REQUIRED_CHECKS,
            label,
        )

        feature_statuses = validate_checks(
            row.get("features"),
            FEATURE_CHECKS,
            label,
        )

        all_statuses = check_statuses | feature_statuses

        if status == "not_run":
            require(
                all_statuses == {"not_run"},
                f"{label}: unexecuted row contains results.",
            )

        if status in {"blocked", "failed"}:
            for field in (
                "reason",
                "owner",
                "retest_condition",
                "upgrade_impact",
            ):
                require(
                    nonempty(row.get(field)),
                    f"{label}: missing {field}.",
                )

        if status == "blocked":
            require(
                "failed" not in all_statuses
                and bool(all_statuses & {"blocked", "not_run"}),
                f"{label}: contradictory blocked row.",
            )

        if status == "failed":
            require(
                "failed" in all_statuses,
                f"{label}: failed row has no failed check.",
            )

        if status == "passed":
            require(
                all_statuses == {"passed"},
                f"{label}: incomplete or unsuccessful checks.",
            )

            for field in (
                "owner",
                "run_id",
                "evidence_reference",
            ):
                require(
                    nonempty(row.get(field)),
                    f"{label}: missing {field}.",
                )

            require(
                isinstance(row.get("source_commit"), str)
                and re.fullmatch(
                    r"[a-f0-9]{40}",
                    row["source_commit"],
                ),
                f"{label}: invalid source commit.",
            )

            require(
                isinstance(row.get("server_image_digest"), str)
                and re.fullmatch(
                    r"sha256:[a-f0-9]{64}",
                    row["server_image_digest"],
                ),
                f"{label}: invalid server image digest.",
            )

            for field in (
                "client_artifact_sha256",
                "companion_artifact_sha256",
                "fixture_sha256",
            ):
                require(
                    sha256(row.get(field)),
                    f"{label}: invalid {field}.",
                )

            require(
                row.get("physical_device") is True,
                f"{label}: physical-device evidence required.",
            )

        run_id = row.get("run_id")

        if run_id is not None:
            require(
                nonempty(run_id) and run_id not in run_ids,
                f"{label}: invalid or reused run ID.",
            )

            run_ids.add(run_id)

        totals[status] += 1

    require(
        seen == expected_rows(),
        "Required compatibility rows are missing.",
    )

    return {
        "pairings": len(PAIRINGS),
        "execution_rows": len(seen),
        "status_counts": totals,
        "register_structure_valid": True,
        "all_rows_declared_passed": (
            totals["passed"] == len(seen)
        ),
        "release_acceptance_verified": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument(
        "register",
        nargs="?",
        type=Path,
    )

    parser.add_argument(
        "--template",
        action="store_true",
        help="Print an unexecuted evidence register.",
    )

    args = parser.parse_args()

    if args.template:
        if args.register is not None:
            parser.error("Use --template without a register.")

        print(json.dumps(create_template(), indent=2))
        return

    if args.register is None:
        parser.error("An evidence register is required.")

    try:
        document = json.loads(args.register.read_text())
        result = validate_matrix(document)
    except (ValueError, TypeError, KeyError, OSError) as error:
        parser.exit(1, f"Invalid evidence register: {error}\n")

    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
