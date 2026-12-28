"""Exercise the release verifier with synthetic asset metadata."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class VerifyReleaseAssets(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.directory = Path(temp.name)
        self.asset = self.directory / "desktop.deb"
        self.asset.write_bytes(b"artifact")
        self.metadata = {
            "name": self.asset.name,
            "size": self.asset.stat().st_size,
            "digest": f"sha256:{hashlib.sha256(b'artifact').hexdigest()}",
        }

    def verify(self, assets, tag="v1.5.0"):
        release = self.directory / "release.json"
        release.write_text(json.dumps({"tag_name": "v1.5.0", "assets": assets}))
        return subprocess.run(
            [
                sys.executable,
                str(Path(__file__).with_name("verify-release-assets.py")),
                str(release),
                tag,
                str(self.directory),
                self.asset.name,
            ],
            capture_output=True,
            text=True,
        )

    def test_matching_asset_passes(self):
        result = self.verify([self.metadata])
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(self.metadata["digest"], result.stdout)

    def test_same_size_corruption_fails(self):
        self.asset.write_bytes(b"tampered")
        result = self.verify([self.metadata])
        self.assertEqual(result.returncode, 1)
        self.assertIn("digest mismatch", result.stderr)

    def test_missing_digest_is_unverified(self):
        result = self.verify([dict(self.metadata, digest=None)])
        self.assertEqual(result.returncode, 1)
        self.assertIn("local SHA-256", result.stderr)

    def test_missing_and_duplicate_assets_fail(self):
        for entries in [[], [self.metadata, self.metadata]]:
            with self.subTest(entries=entries):
                result = self.verify(entries)
                self.assertEqual(result.returncode, 1)
                self.assertIn("exactly one matching published asset", result.stderr)

    def test_missing_local_artifact_fails(self):
        self.asset.unlink()
        result = self.verify([self.metadata])
        self.assertEqual(result.returncode, 1)
        self.assertIn("local asset missing", result.stderr)

    def test_size_mismatch_fails(self):
        result = self.verify([dict(self.metadata, size=1)])
        self.assertEqual(result.returncode, 1)
        self.assertIn("size mismatch", result.stderr)

    def test_metadata_for_wrong_tag_fails(self):
        result = self.verify([self.metadata], tag="v1.4.0")
        self.assertEqual(result.returncode, 1)
        self.assertIn("release tag does not match", result.stderr)


if __name__ == "__main__":
    unittest.main()
