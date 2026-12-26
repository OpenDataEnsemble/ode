#!/usr/bin/env python3
"""Check that recorded attachment results apply to one exact ODE candidate."""

import argparse
import json
from pathlib import Path
import re
import sys


SUITES = ("server_contract", "formulus_retry")
SHA = re.compile(r"[0-9a-f]{40}")
RUN = re.compile(r"https://github\.com/OpenDataEnsemble/ode/actions/runs/[1-9][0-9]*(?:/job/[1-9][0-9]*)?")


def validate(record):
    if not isinstance(record, dict):
        return ["Evidence must be a JSON object"]

    candidate = record.get("candidate_commit")
    if not isinstance(candidate, str) or not SHA.fullmatch(candidate):
        return ["candidate_commit must be a full lowercase Git commit SHA"]

    errors = []
    for suite in SUITES:
        result = record.get(suite)
        if not isinstance(result, dict):
            errors.append(f"{suite}: result is missing")
            continue

        if result.get("head_sha") != candidate:
            errors.append(f"{suite}: run commit differs from candidate")
        run = result.get("run_url")
        if not isinstance(run, str) or not RUN.fullmatch(run):
            errors.append(f"{suite}: expected an upstream GitHub Actions run or job URL")
        if result.get("conclusion") != "success":
            errors.append(f"{suite}: suite must have passed")
        count = result.get("passed_tests")
        if type(count) is not int or count < 1:
            errors.append(f"{suite}: expected a nonzero passing test count")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("record", type=Path)
    args = parser.parse_args()
    try:
        errors = validate(json.loads(args.record.read_text(encoding="utf-8")))
    except (OSError, ValueError, RecursionError) as error:
        errors = [f"Cannot read evidence: {error}"]
    if errors:
        for error in errors:
            print(error, file=sys.stderr)
        return 1
    print("Both attachment evidence entries match the recorded candidate commit.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
