"""Regression tests for release compatibility evidence."""

import copy
import unittest

from verify_preservation import (
    verify_export_rows,
    verify_snapshots,
)


class PreservationTests(unittest.TestCase):
    def setUp(self):
        self.record = {
            "observation_id": "observation-a",
            "form_type": "sample",
            "form_version": 1,
            "data": {
                "profile": "A",
                "photo": "attachment-a",
                "rating": 4,
                "notes": None,
                "details": {"complete": True},
            },
            "deleted": False,
        }

        self.original = {
            "bytes": 12,
            "sha256": "a" * 64,
        }

        self.journal = {
            "run_id": "synthetic-run",
            "generation": 1,
            "records": [self.record],
            "originals": {
                "attachment-a": self.original,
            },
        }

        self.before = {
            "run_id": "synthetic-run",
            "generation": 1,
            "records": [copy.deepcopy(self.record)],
            "observation_count": 1,
            "attachments": {
                "attachment-a": self.original.copy(),
            },
            "users": {"synthetic-admin": "admin"},
            "bundles": {
                "versions": ["0002", "0001 *"],
            },
        }

        self.updated = copy.deepcopy(self.before)
        self.updated["bundles"]["versions"] = [
            "0002 *", "0001"
        ]

        self.restored = copy.deepcopy(self.before)

        self.row = {
            "observation_id": "observation-a",
            "form_type": "sample",
            "form_version": 1,
            "data_profile": "A",
            "data_photo": "attachment-a",
            "data_rating": 4.0,
            "data_notes": None,
            "data_details": '{"complete": true}',
        }

    def verify(self):
        return verify_snapshots(
            self.journal,
            self.before,
            self.updated,
            self.restored,
            "0001",
            "0002",
        )

    def test_accepts_preserved_snapshots(self):
        self.assertTrue(
            self.verify()["snapshot_preservation_verified"]
        )

    def test_rejects_changed_observation(self):
        self.updated["records"][0]["data"]["profile"] = "B"

        with self.assertRaisesRegex(ValueError, "content changed"):
            self.verify()

    def test_rejects_boolean_replaced_by_number_in_snapshot(self):
        # Python treats True == 1 even when nested inside dictionaries.
        self.updated["records"][0]["data"]["details"]["complete"] = 1

        with self.assertRaisesRegex(ValueError, "content changed"):
            self.verify()

    def test_rejects_missing_attachment(self):
        self.restored["attachments"] = {}

        with self.assertRaisesRegex(ValueError, "attachment"):
            self.verify()

    def test_rejects_changed_attachment_hash(self):
        self.updated["attachments"]["attachment-a"]["sha256"] = (
            "b" * 64
        )

        with self.assertRaisesRegex(ValueError, "hashes changed"):
            self.verify()

    def test_rejects_changed_accounts(self):
        self.updated["users"]["unexpected-user"] = "read-only"

        with self.assertRaisesRegex(ValueError, "Account"):
            self.verify()

    def test_rejects_wrong_active_bundle(self):
        self.restored["bundles"]["versions"] = ["0002 *", "0001"]

        with self.assertRaisesRegex(ValueError, "active bundle"):
            self.verify()

    def test_rejects_changed_repository_generation(self):
        self.updated["generation"] = 2

        with self.assertRaisesRegex(ValueError, "generation"):
            self.verify()

    def test_accepts_matching_export(self):
        result = verify_export_rows(self.journal, [self.row])
        self.assertTrue(result["export_contents_verified"])

    def test_rejects_changed_exported_field_value(self):
        for changed in (5.0, "4", True):
            with self.subTest(changed=changed):
                self.row["data_rating"] = changed
                with self.assertRaisesRegex(ValueError, "value or type.*rating"):
                    verify_export_rows(self.journal, [self.row])

    def test_rejects_missing_exported_field(self):
        for column in ("data_rating", "data_notes"):
            with self.subTest(column=column):
                row = self.row.copy()
                del row[column]
                with self.assertRaisesRegex(ValueError, f"missing.*{column[5:]}"):
                    verify_export_rows(self.journal, [row])

    def test_rejects_unexpected_answers_in_sparse_export_rows(self):
        second = copy.deepcopy(self.record)
        second["observation_id"] = "observation-b"
        second["data"] = {"profile": "B", "comment": "Only B"}
        self.journal["records"].append(second)

        # Parquet uses the same columns for every row of this form.
        first_row = {**self.row, "data_comment": None}
        second_row = dict.fromkeys(first_row)
        second_row.update(
            observation_id="observation-b",
            form_type="sample",
            form_version=1,
            data_profile="B",
            data_comment="Only B",
        )
        rows = [first_row, second_row]
        self.assertTrue(
            verify_export_rows(self.journal, rows)["export_contents_verified"]
        )

        for answer in ("Only B", False, 0, ""):
            with self.subTest(answer=answer):
                first_row["data_comment"] = answer
                with self.assertRaisesRegex(ValueError, "unexpected.*comment"):
                    verify_export_rows(self.journal, rows)

    def test_rejects_changed_nested_exported_field_type(self):
        self.row["data_details"] = '{"complete": 1}'
        with self.assertRaisesRegex(ValueError, "value or type.*details"):
            verify_export_rows(self.journal, [self.row])

    def test_rejects_duplicate_export_rows(self):
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            verify_export_rows(
                self.journal, [self.row, self.row]
            )

    def test_rejects_missing_exported_observation(self):
        with self.assertRaisesRegex(ValueError, "missing"):
            verify_export_rows(self.journal, [])

    def test_rejects_missing_export_attachment(self):
        self.row["data_photo"] = None

        with self.assertRaisesRegex(ValueError, "attachment"):
            verify_export_rows(self.journal, [self.row])

    def test_rejects_changed_export_profile(self):
        self.row["data_profile"] = "B"

        with self.assertRaisesRegex(ValueError, "profile"):
            verify_export_rows(self.journal, [self.row])

    def test_rejects_changed_export_form_version(self):
        self.row["form_version"] = 2

        with self.assertRaisesRegex(ValueError, "version"):
            verify_export_rows(self.journal, [self.row])


if __name__ == "__main__":
    unittest.main()
