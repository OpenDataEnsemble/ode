#!/usr/bin/env python3
"""Compare a reviewed Play preflight record with a downloaded prerelease AAB."""

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys


def validate_candidate(release, evidence, tag_commit):
    tag = release.get("tag_name")
    if (
        not isinstance(tag, str)
        or not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+-[0-9A-Za-z.-]+", tag)
        or release.get("prerelease") is not True
        or release.get("draft") is not False
        or evidence.get("tag") != tag
    ):
        raise ValueError("Expected a published prerelease matching the reviewed tag.")
    if not re.fullmatch(r"[a-f0-9]{40}", tag_commit) or evidence.get("commit") != tag_commit:
        raise ValueError("Resolved tag commit does not match reviewed evidence.")
    if evidence.get("package_id") != "org.opendataensemble.formulus":
        raise ValueError("Unexpected Formulus package identity.")
    if evidence.get("version_name") != tag[1:].split("-", 1)[0]:
        raise ValueError("AAB version name does not match the prerelease version.")
    for key in ("publisher_approval", "signing_verification", "track_eligibility"):
        if not isinstance(evidence.get(key), str) or not evidence[key].strip():
            raise ValueError(f"Missing evidence reference: {key}.")
    code = evidence.get("version_code")
    previous = [evidence.get("highest_play_code"), evidence.get("highest_fdroid_code")]
    if (
        type(code) is not int
        or not 0 < code <= 2_100_000_000
        or code % 4
        or any(type(value) is not int or value < 0 for value in previous)
        or code <= max(previous)
    ):
        raise ValueError("Candidate code must be four-code aligned and exceed both channel ceilings.")
    return tag


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("evidence", type=Path)
    parser.add_argument("tag_commit", help="Full commit resolved independently from the official tag")
    parser.add_argument("artifact_dir", type=Path)
    args = parser.parse_args()
    try:
        release = json.loads(args.release.read_text(encoding="utf-8"))
        evidence = json.loads(args.evidence.read_text(encoding="utf-8"))
        if not isinstance(release, dict) or not isinstance(evidence, dict):
            raise ValueError("Release and evidence must be JSON objects.")
        tag = validate_candidate(release, evidence, args.tag_commit)
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")
    result = subprocess.run([
        sys.executable, str(Path(__file__).with_name("verify-release-assets.py")),
        str(args.release), tag, str(args.artifact_dir), "app-release.aab",
    ])
    if result.returncode == 0:
        print("Candidate record and published AAB digest match.")
    return result.returncode


if __name__ == "__main__":
    sys.exit(main())
