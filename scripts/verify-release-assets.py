#!/usr/bin/env python3
"""Check downloaded release assets against metadata from GitHub's Releases API."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path, help="GitHub release JSON")
    parser.add_argument("tag", help="Expected release tag")
    parser.add_argument("directory", type=Path, help="Directory with downloaded assets")
    parser.add_argument("names", nargs="+", help="Exact asset basenames")
    args = parser.parse_args()

    try:
        release = json.loads(args.release.read_text(encoding="utf-8"))
        if not isinstance(release, dict) or release.get("tag_name") != args.tag:
            raise ValueError("release tag does not match")
        assets = release.get("assets")
        if not isinstance(assets, list) or any(not isinstance(asset, dict) for asset in assets):
            raise ValueError("invalid release asset list")
    except (OSError, ValueError) as error:
        print(f"Invalid release metadata: {error}", file=sys.stderr)
        return 1

    passed = True
    for name in args.names:
        try:
            if Path(name).name != name or name in {"", ".", ".."} or "\\" in name:
                raise ValueError("expected an asset basename")
            entries = [asset for asset in assets if asset.get("name") == name]
            if len(entries) != 1:
                raise ValueError("expected exactly one matching published asset")
            asset = entries[0]
            size = asset.get("size")
            if type(size) is not int or size < 0:
                raise ValueError("invalid published size")
            path = args.directory / name
            if not path.is_file():
                raise ValueError("local asset missing or not a regular file")
            if path.stat().st_size != size:
                raise ValueError("size mismatch")
            with path.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            published = asset.get("digest")
            if not isinstance(published, str) or not re.fullmatch(r"sha256:[0-9a-fA-F]{64}", published):
                raise ValueError(f"no usable published SHA-256; local SHA-256 {digest}")
            if published.lower() != f"sha256:{digest}":
                raise ValueError(f"digest mismatch; local SHA-256 {digest}")
            print(f"PASS {name} ({size} bytes) sha256:{digest}")
        except (OSError, ValueError) as error:
            print(f"UNVERIFIED {name}: {error}", file=sys.stderr)
            passed = False
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
