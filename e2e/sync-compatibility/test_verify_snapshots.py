"""Regression coverage for captured compatibility snapshots."""

import copy
import hashlib
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

from verify_snapshots import verify_round_trip


STAGES = (
    "before",
    "desktop",
    "edited_desktop",
    "mobile",
    "export",
)


class SnapshotVerificationTests(unittest.TestCase):

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)

        self.root = Path(self.temporary.name)

        external_fixture = os.environ.get("ODE_OFFLINE_FIXTURE")

        if external_fixture:
            fixture = Path(external_fixture)
        else:
            fixture = self.create_synthetic_fixture()

        self.fixture = fixture

        manifest = json.loads(
            (fixture / "sample.json").read_text()
        )

        for row in manifest["records"]:
            key = row["key"]

            row["id"] = f"synthetic-observation-{key}"
            row["revision"] = 1
            row["formVersion"] = "1.0"

            if "original" in row:
                row["original"]["reference"] = (
                    f"synthetic-attachment-{key}"
                )

        for stage in STAGES:
            directory = self.root / stage
            directory.mkdir()

            shutil.copytree(
                fixture / "originals",
                directory / "originals",
            )

            snapshot = copy.deepcopy(manifest)

            if stage in (
                "edited_desktop", "mobile", "export"
            ):
                row = next(
                    row for row in snapshot["records"]
                    if row["key"] == "A01"
                )

                row["value"] = 101
                row["revision"] = 2

            self.write_manifest(stage, snapshot)

    def create_synthetic_fixture(self):
        """Create deterministic unit-test data without external files."""
        fixture = self.root / "fixture"
        originals = fixture / "originals"
        originals.mkdir(parents=True)

        records = []

        attachment_types = {
            2: ("photo", "png"),
            3: ("audio", "wav"),
            4: ("signature", "png"),
        }

        for profile in ("A", "B"):
            for number in range(1, 6):
                key = f"{profile}{number:02d}"

                row = {
                    "key": key,
                    "profile": profile,
                    "name": f"Site {number:02d}",
                    "value": number + (10 if profile == "B" else 0),
                    "device": (
                        "Android" if number % 2 else "iPhone"
                    ),
                }

                if number == 1:
                    row["gps"] = [
                        0.01 if profile == "A" else 0.02,
                        -0.01,
                    ]

                if number in attachment_types:
                    kind, extension = attachment_types[number]
                    filename = f"{key}.{extension}"

                    # Opaque bytes exercise integrity, not media decoding.
                    content = f"synthetic-{kind}-{key}".encode()

                    (originals / filename).write_bytes(content)

                    row["original"] = {
                        "kind": kind,
                        "file": filename,
                        "bytes": len(content),
                        "sha256": hashlib.sha256(content).hexdigest(),
                    }

                records.append(row)

        manifest = {
            "version": 1,
            "counts": {"A": 5, "B": 5},
            "records": records,
        }

        (fixture / "sample.json").write_text(
            json.dumps(manifest, indent=2) + chr(10)
        )

        return fixture

    def manifest(self, stage):
        return json.loads(
            (self.root / stage / "sample.json").read_text()
        )

    def write_manifest(self, stage, manifest):
        path = self.root / stage / "sample.json"

        path.write_text(
            json.dumps(manifest, indent=2) + "\n"
        )

    def change_record(self, stage, record_key, **changes):
        manifest = self.manifest(stage)

        row = next(
            row for row in manifest["records"]
            if row["key"] == record_key
        )

        row.update(changes)

        self.write_manifest(stage, manifest)

    def verify(self):
        return verify_round_trip(
            *(self.root / stage for stage in STAGES)
        )

    def test_valid_round_trip(self):
        result = self.verify()

        self.assertEqual(result["observations_verified"], 10)
        self.assertEqual(result["profiles_verified"], 2)

        self.assertEqual(
            result["original_attachments_verified"], 6
        )

        self.assertTrue(
            result["snapshot_integrity_verified"]
        )

        self.assertFalse(
            result["release_acceptance_verified"]
        )

        self.assertFalse(
            result["revision_order_verified"]
        )

    def test_missing_observation_is_rejected(self):
        manifest = self.manifest("mobile")
        manifest["records"].pop()

        self.write_manifest("mobile", manifest)

        with self.assertRaisesRegex(
            ValueError, "ten observations"
        ):
            self.verify()

    def test_duplicate_observation_id_is_rejected(self):
        self.change_record(
            "desktop", "A02",
            id="synthetic-observation-A01",
        )

        with self.assertRaisesRegex(
            ValueError, "duplicate observation ID"
        ):
            self.verify()

    def test_duplicate_fixture_key_is_rejected(self):
        self.change_record(
            "desktop", "A02", key="A01"
        )

        with self.assertRaisesRegex(
            ValueError, "duplicate fixture key"
        ):
            self.verify()

    def test_cross_profile_record_is_rejected(self):
        self.change_record(
            "mobile", "A01", profile="B"
        )

        with self.assertRaisesRegex(
            ValueError, "incorrect profile"
        ):
            self.verify()

    def test_wrong_profile_counts_are_rejected(self):
        manifest = self.manifest("desktop")

        manifest["counts"] = {"A": 6, "B": 4}

        self.write_manifest("desktop", manifest)

        with self.assertRaisesRegex(
            ValueError, "profile counts"
        ):
            self.verify()

    def test_changed_form_version_is_rejected(self):
        self.change_record(
            "mobile", "A02", formVersion="2.0"
        )

        with self.assertRaisesRegex(
            ValueError, "Mobile return pull"
        ):
            self.verify()

    def test_missing_original_is_rejected(self):
        path = self.root / "desktop" / "originals" / "A02.png"
        path.unlink()

        with self.assertRaisesRegex(
            ValueError, "original file missing"
        ):
            self.verify()

    def test_same_size_corruption_is_rejected(self):
        path = self.root / "mobile" / "originals" / "A03.wav"

        content = bytearray(path.read_bytes())
        content[-1] ^= 1

        path.write_bytes(content)

        with self.assertRaisesRegex(
            ValueError, "original hash mismatch"
        ):
            self.verify()

    def test_truncated_original_is_rejected(self):
        path = self.root / "desktop" / "originals" / "A02.png"

        path.write_bytes(path.read_bytes()[:-1])

        with self.assertRaisesRegex(
            ValueError, "byte count mismatch"
        ):
            self.verify()

    def test_unexpected_thumbnail_is_rejected(self):
        path = (
            self.root / "mobile" /
            "originals" / "thumbnail.png"
        )

        path.write_bytes(b"synthetic-thumbnail")

        with self.assertRaisesRegex(
            ValueError, "Unexpected or missing original"
        ):
            self.verify()

    def test_attachment_reference_change_is_rejected(self):
        manifest = self.manifest("mobile")

        row = next(
            row for row in manifest["records"]
            if row["key"] == "A02"
        )

        row["original"]["reference"] = "different-reference"

        self.write_manifest("mobile", manifest)

        with self.assertRaisesRegex(
            ValueError, "Mobile return pull"
        ):
            self.verify()

    def test_unexpected_desktop_edit_is_rejected(self):
        self.change_record(
            "edited_desktop", "B01", value=101
        )

        with self.assertRaisesRegex(
            ValueError, "Desktop edit changed"
        ):
            self.verify()

    def test_missing_intended_edit_is_rejected(self):
        self.change_record(
            "edited_desktop", "A01", value=1
        )

        with self.assertRaisesRegex(
            ValueError, "Desktop edit was not captured"
        ):
            self.verify()

    def test_unchanged_edit_revision_is_rejected(self):
        self.change_record(
            "edited_desktop", "A01", revision=1
        )

        with self.assertRaisesRegex(
            ValueError, "revision did not change"
        ):
            self.verify()

    def test_stale_mobile_revision_is_rejected(self):
        self.change_record(
            "mobile", "A01", revision=1
        )

        with self.assertRaisesRegex(
            ValueError, "Mobile return pull"
        ):
            self.verify()

    def test_mobile_revision_must_match_desktop(self):
        self.change_record(
            "mobile", "A01", revision=3
        )

        with self.assertRaisesRegex(
            ValueError, "Mobile return pull"
        ):
            self.verify()

    def test_export_identity_change_is_rejected(self):
        self.change_record(
            "export", "A01", id="unexpected-export-id"
        )

        with self.assertRaisesRegex(
            ValueError, "Export snapshot differs"
        ):
            self.verify()

    def test_boolean_value_is_rejected(self):
        self.change_record(
            "before", "A01", value=True
        )

        with self.assertRaisesRegex(
            ValueError, "invalid observation value"
        ):
            self.verify()

    def test_reused_snapshot_directory_is_rejected(self):
        paths = [
            self.root / stage for stage in STAGES
        ]

        paths[1] = paths[0]

        with self.assertRaisesRegex(
            ValueError, "separate snapshot directory"
        ):
            verify_round_trip(*paths)

    def test_invalid_baseline_value_is_rejected(self):
        self.change_record(
            "before", "B01", value=1
        )

        with self.assertRaisesRegex(
            ValueError, "incorrect baseline value"
        ):
            self.verify()

    def test_original_fixture_is_not_modified(self):
        self.verify()

        fixture = self.fixture

        original = json.loads(
            (fixture / "sample.json").read_text()
        )

        self.assertEqual(
            original["counts"], {"A": 5, "B": 5}
        )

        self.assertTrue(
            all("id" not in row for row in original["records"])
        )


if __name__ == "__main__":
    unittest.main()
