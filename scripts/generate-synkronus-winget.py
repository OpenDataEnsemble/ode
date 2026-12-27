#!/usr/bin/env python3
"""Generate local WinGet manifests from a stable ODE release JSON."""

import argparse
import json
import re
from pathlib import Path

import yaml


MANIFEST_VERSION = "1.28.0"
ARCHITECTURES = {"x64": "amd64", "arm64": "arm64"}
DOWNLOAD_ROOT = "https://github.com/OpenDataEnsemble/ode/releases/download"


def stable_installers(release):
    if not isinstance(release, dict):
        raise ValueError("Expected a release object.")
    tag = release.get("tag_name")
    if (
        not isinstance(tag, str)
        or not re.fullmatch(r"v(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", tag)
        or release.get("draft") is not False
        or release.get("prerelease") is not False
    ):
        raise ValueError("Expected a published stable release with a vMAJOR.MINOR.PATCH tag.")
    assets = release.get("assets")
    if not isinstance(assets, list) or any(not isinstance(a, dict) for a in assets):
        raise ValueError("Expected a release asset list.")

    installers = {}
    for architecture, suffix in ARCHITECTURES.items():
        name = f"synkronus-cli-windows-{suffix}.exe"
        matches = [asset for asset in assets if asset.get("name") == name]
        if len(matches) != 1:
            raise ValueError(f"Expected exactly one asset named {name}.")
        asset = matches[0]
        url = f"{DOWNLOAD_ROOT}/{tag}/{name}"
        if asset.get("browser_download_url") != url:
            raise ValueError(f"Unexpected release URL for {name}.")
        digest = asset.get("digest")
        if not isinstance(digest, str) or not re.fullmatch(r"sha256:[0-9a-fA-F]{64}", digest):
            raise ValueError(f"Missing or invalid published SHA-256 for {name}.")
        installers[architecture] = (url, digest[7:].upper())
    return tag[1:], installers


def manifests(release, identifier):
    """Build and serialize the three WinGet manifests."""
    if not re.fullmatch(r"[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+", identifier):
        raise ValueError("Use a dotted WinGet package identifier, such as Publisher.Package.")

    version, installers = stable_installers(release)
    common = {
        "PackageIdentifier": identifier,
        "PackageVersion": version,
    }

    version_fields = {
        "DefaultLocale": "en-US",
    }

    locale_fields = {
        "PackageLocale": "en-US",
        "Publisher": "Open Data Ensemble",
        "PackageName": "Synkronus CLI",
        "License": "MIT",
        "ShortDescription": "Command line client for Synkronus",
    }

    installer_fields = {
        "InstallerType": "portable",
        "Commands": ["synk"],
        "Installers": [
            {
                "Architecture": architecture,
                "InstallerUrl": url,
                "InstallerSha256": digest,
            }
            for architecture, (url, digest) in installers.items()
        ],
    }

    return {
        f"{identifier}{suffix}.yaml": yaml.safe_dump(
            {
                **common,
                **fields,
                "ManifestType": kind,
                "ManifestVersion": MANIFEST_VERSION,
            },
            sort_keys=False,
            allow_unicode=True,
        )
        for suffix, fields, kind in (
            ("", version_fields, "version"),
            (".installer", installer_fields, "installer"),
            (".locale.en-US", locale_fields, "defaultLocale"),
        )
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", type=Path)
    parser.add_argument("output", type=Path, help="New directory for the manifests")
    parser.add_argument("--package-id", required=True, help="Proposed package identifier")
    args = parser.parse_args()
    try:
        files = manifests(json.loads(args.release.read_text(encoding="utf-8")), args.package_id)
        args.output.mkdir()
        for name, content in files.items():
            (args.output / name).write_text(content, encoding="utf-8")
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
