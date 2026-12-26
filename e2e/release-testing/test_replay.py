"""Regression tests for synthetic fixture identity preservation."""

import json
import tempfile
import unittest
import uuid
from pathlib import Path

from configure import write_private
from seed import FORM_TYPE, FORM_VERSION, replay_records


class ReplayTests(unittest.TestCase):
    """Verify replay accepts only the expected synthetic dataset."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)

        self.directory = Path(self.temp.name)
        self.metadata = {"run_id": "replay-test"}

        client_id = str(
            uuid.uuid5(
                uuid.NAMESPACE_URL,
                "ode-release:replay-test",
            )
        )

        self.rows = []
        self.records = []
        self.originals = {}

        for index in range(1, 6):
            key = f"A{index:02d}"

            row = {
                "key": key,
                "profile": "A",
                "device": "synthetic-device",
                "name": f"Site {index}",
                "value": index,
            }

            data = dict(row)

            if index <= 3:
                reference = f"{uuid.uuid4()}.png"

                row["original"] = {
                    "kind": "photo",
                    "file": f"{key}.png",
                    "bytes": 10,
                    "sha256": "a" * 64,
                }

                data["photo"] = reference

                self.originals[reference] = {
                    "key": key,
                    "file": f"{key}.png",
                    "bytes": 10,
                    "sha256": "a" * 64,
                }

            self.rows.append(row)

            self.records.append({
                "observation_id": str(uuid.uuid4()),
                "form_type": FORM_TYPE,
                "form_version": FORM_VERSION,
                "data": data,
                "deleted": False,
                "author": "release-field-a",
                "device_id": client_id,
            })

        self.journal = {
            "run_id": "replay-test",
            "profile": "A",
            "generation": 1,
            "records": self.records,
            "originals": self.originals,
        }

    def save_journal(self):
        write_private(
            self.directory / "seed-generation-1.json",
            json.dumps(self.journal),
        )

    def replay(self, generation=2):
        return replay_records(
            self.directory,
            self.metadata,
            self.rows,
            "A",
            generation,
            1,
        )

    def test_preserves_original_identities(self):
        self.save_journal()

        records, originals = self.replay()

        self.assertEqual(records, self.records)
        self.assertEqual(originals, self.originals)

    def test_rejects_another_run(self):
        self.journal["run_id"] = "another-run"
        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()

    def test_rejects_another_profile(self):
        self.journal["profile"] = "B"
        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()

    def test_rejects_same_generation(self):
        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay(generation=1)

    def test_rejects_duplicate_observation_ids(self):
        self.records[1]["observation_id"] = (
            self.records[0]["observation_id"]
        )

        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()

    def test_rejects_modified_observation_values(self):
        self.records[0]["data"]["value"] = 999
        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()

    def test_rejects_modified_attachment_hash(self):
        reference = next(iter(self.originals))

        self.originals[reference]["sha256"] = "b" * 64

        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()

    def test_rejects_unexpected_attachment_reference(self):
        self.records[0]["data"]["photo"] = (
            f"{uuid.uuid4()}.png"
        )

        self.save_journal()

        with self.assertRaises(ValueError):
            self.replay()


if __name__ == "__main__":
    unittest.main()
