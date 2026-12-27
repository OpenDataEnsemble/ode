"""Manifest regression tests using stable release metadata."""

import runpy
import unittest
from pathlib import Path

import yaml


generate = runpy.run_path(str(Path(__file__).with_name("generate-synkronus-winget.py")))
manifests = generate["manifests"]
PACKAGE = "Example.SynkronusCli"


class WinGetTests(unittest.TestCase):
    def setUp(self):
        root = generate["DOWNLOAD_ROOT"]
        self.release = {
            "tag_name": "v1.4.0",
            "draft": False,
            "prerelease": False,
            "assets": [
                {
                    "name": f"synkronus-cli-windows-{arch}.exe",
                    "browser_download_url": f"{root}/v1.4.0/synkronus-cli-windows-{arch}.exe",
                    "digest": "sha256:" + char * 64,
                }
                for arch, char in (("amd64", "a"), ("arm64", "b"))
            ],
        }

    def parsed_manifests(self):
        return {
            name: yaml.safe_load(content)
            for name, content in manifests(self.release, PACKAGE).items()
        }

    def test_generates_exactly_three_manifest_files(self):
        self.assertEqual(
            set(self.parsed_manifests()),
            {
                f"{PACKAGE}.yaml",
                f"{PACKAGE}.installer.yaml",
                f"{PACKAGE}.locale.en-US.yaml",
            },
        )

    def test_installer_manifest(self):
        installer = self.parsed_manifests()[f"{PACKAGE}.installer.yaml"]

        self.assertEqual(
            installer,
            {
                "PackageIdentifier": PACKAGE,
                "PackageVersion": "1.4.0",
                "InstallerType": "portable",
                "Commands": ["synk"],
                "Installers": [
                    {
                        "Architecture": architecture,
                        "InstallerUrl": asset["browser_download_url"],
                        "InstallerSha256": asset["digest"][7:].upper(),
                    }
                    for architecture, asset in zip(
                        ("x64", "arm64"), self.release["assets"]
                    )
                ],
                "ManifestType": "installer",
                "ManifestVersion": "1.28.0",
            },
        )

    def test_default_locale_manifest(self):
        locale = self.parsed_manifests()[f"{PACKAGE}.locale.en-US.yaml"]

        self.assertEqual(
            locale,
            {
                "PackageIdentifier": PACKAGE,
                "PackageVersion": "1.4.0",
                "PackageLocale": "en-US",
                "Publisher": "Open Data Ensemble",
                "PackageName": "Synkronus CLI",
                "License": "MIT",
                "ShortDescription": "Command line client for Synkronus",
                "ManifestType": "defaultLocale",
                "ManifestVersion": "1.28.0",
            },
        )

    def test_version_manifest(self):
        version = self.parsed_manifests()[f"{PACKAGE}.yaml"]

        self.assertEqual(
            version,
            {
                "PackageIdentifier": PACKAGE,
                "PackageVersion": "1.4.0",
                "DefaultLocale": "en-US",
                "ManifestType": "version",
                "ManifestVersion": "1.28.0",
            },
        )

    def test_numeric_only_sha256_remains_a_string(self):
        self.release["assets"][0]["digest"] = "sha256:" + "1" * 64
        installer = self.parsed_manifests()[f"{PACKAGE}.installer.yaml"]

        digest = installer["Installers"][0]["InstallerSha256"]
        self.assertIsInstance(digest, str)
        self.assertEqual(digest, "1" * 64)

    def test_invalid_package_identifier(self):
        for identifier in ("invalid", "Example/Package", "Example..Package"):
            with self.subTest(identifier=identifier):
                with self.assertRaisesRegex(ValueError, "dotted"):
                    manifests(self.release, identifier)

    def test_rejects_unstable_release(self):
        for changes in ({"prerelease": True}, {"draft": True}, {"tag_name": "v1.4.0-rc.1"}):
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, "stable"):
                manifests({**self.release, **changes}, PACKAGE)

    def test_rejects_missing_or_duplicate_architecture(self):
        for assets in (self.release["assets"][:1], self.release["assets"] * 2):
            with self.subTest(assets=assets), self.assertRaisesRegex(ValueError, "exactly one"):
                manifests({**self.release, "assets": assets}, PACKAGE)

    def test_rejects_missing_or_bad_digest(self):
        for digest in (None, "sha256:bad"):
            with self.subTest(digest=digest), self.assertRaisesRegex(ValueError, "SHA-256"):
                self.release["assets"][0]["digest"] = digest
                manifests(self.release, PACKAGE)

    def test_rejects_wrong_asset_origin(self):
        self.release["assets"][0]["browser_download_url"] = "https://example.org/tool.exe"
        with self.assertRaisesRegex(ValueError, "Unexpected release URL"):
            manifests(self.release, PACKAGE)


if __name__ == "__main__":
    unittest.main()
