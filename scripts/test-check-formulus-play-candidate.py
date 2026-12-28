"""Check Play candidate evidence using a synthetic prerelease."""

import hashlib
import json
from pathlib import Path
import runpy
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).with_name("check-formulus-play-candidate.py")
validate = runpy.run_path(str(SCRIPT))["validate_candidate"]
COMMIT = "a" * 40


class PlayCandidateTests(unittest.TestCase):
    def setUp(self):
        self.release = {"tag_name": "v1.5.0-rc.1", "prerelease": True, "draft": False}
        self.evidence = {
            "tag": self.release["tag_name"], "commit": COMMIT,
            "package_id": "org.opendataensemble.formulus",
            "version_name": "1.5.0", "version_code": 116,
            "highest_play_code": 112, "highest_fdroid_code": 111,
            "publisher_approval": "test fixture",
            "signing_verification": "test fixture",
            "track_eligibility": "test fixture",
        }

    def test_rejects_unaligned_reused_and_invalid_codes(self):
        for code in (115, 112, True, "116"):
            with self.subTest(code=code), self.assertRaisesRegex(ValueError, "code"):
                validate(self.release, {**self.evidence, "version_code": code}, COMMIT)

    def test_rejects_missing_publisher_evidence(self):
        del self.evidence["publisher_approval"]
        with self.assertRaisesRegex(ValueError, "publisher_approval"):
            validate(self.release, self.evidence, COMMIT)

    def test_rejects_stable_and_wrong_commit(self):
        with self.assertRaisesRegex(ValueError, "prerelease"):
            validate({**self.release, "prerelease": False}, self.evidence, COMMIT)
        with self.assertRaisesRegex(ValueError, "commit"):
            validate(self.release, self.evidence, "b" * 40)

    def test_rejects_wrong_application_version(self):
        with self.assertRaisesRegex(ValueError, "version name"):
            validate(self.release, {**self.evidence, "version_name": "1.4.0"}, COMMIT)

    def test_verifies_actual_bytes_and_rejects_corruption(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            asset = directory / "app-release.aab"
            asset.write_bytes(b"bundle")
            self.release["assets"] = [{
                "name": asset.name, "size": 6,
                "digest": "sha256:" + hashlib.sha256(b"bundle").hexdigest(),
            }]
            release_file = directory / "release.json"
            evidence_file = directory / "evidence.json"
            release_file.write_text(json.dumps(self.release))
            evidence_file.write_text(json.dumps(self.evidence))
            command = [sys.executable, str(SCRIPT), str(release_file),
                       str(evidence_file), COMMIT, str(directory)]
            self.assertEqual(subprocess.run(command, capture_output=True).returncode, 0)
            asset.write_bytes(b"broken")
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 1)
            self.assertIn("digest mismatch", result.stderr)


if __name__ == "__main__":
    unittest.main()
