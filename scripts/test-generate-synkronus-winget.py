"""Manifest regression tests using stable release metadata."""

import runpy
import unittest
from pathlib import Path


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

    def test_generates_two_portable_architectures_and_three_files(self):
        generated = manifests(self.release, PACKAGE)
        self.assertEqual(len(generated), 3)
        installer = generated[f"{PACKAGE}.installer.yaml"]
        self.assertIn('PackageVersion: "1.4.0"', installer)
        self.assertIn("InstallerType: portable", installer)
        for architecture, asset in zip(("x64", "arm64"), self.release["assets"]):
            self.assertIn(
                f"Architecture: {architecture}\n    InstallerUrl: {asset['browser_download_url']}\n"
                f"    InstallerSha256: \"{asset['digest'][7:].upper()}\"",
                installer,
            )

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
