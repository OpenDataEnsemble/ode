"""Regression coverage for compatibility evidence declarations."""

import copy
import unittest

from compatibility_matrix import create_template, validate_matrix


class CompatibilityMatrixTests(unittest.TestCase):

    def setUp(self):
        self.document = create_template()
        self.row = self.document["rows"][0]

    def verify(self):
        return validate_matrix(self.document)

    def reject(self, message):
        with self.assertRaisesRegex(ValueError, message):
            self.verify()

    def mark_passed(self, row, run_id="synthetic-run-1"):
        """Populate synthetic declarations, not execution evidence."""
        row.update({
            "status": "passed",
            "owner": "synthetic-tester",
            "run_id": run_id,
            "evidence_reference": "synthetic-evidence",
            "source_commit": "a" * 40,
            "server_image_digest": "sha256:" + "b" * 64,
            "client_artifact_sha256": "c" * 64,
            "companion_artifact_sha256": "d" * 64,
            "fixture_sha256": "e" * 64,
            "physical_device": True,
        })

        for group in ("checks", "features"):
            for result in row[group].values():
                result.update({
                    "status": "passed",
                    "evidence": "synthetic-evidence",
                })

    def mark_blocked(self, row):
        row.update({
            "status": "blocked",
            "reason": "Synthetic unavailable build",
            "owner": "synthetic-tester",
            "retest_condition": "Build becomes available",
            "upgrade_impact": "Compatibility remains unknown",
        })

    def test_empty_template(self):
        result = self.verify()
        self.assertEqual(result["pairings"], 5)
        self.assertEqual(result["execution_rows"], 8)
        self.assertEqual(result["status_counts"]["not_run"], 8)
        self.assertFalse(result["release_acceptance_verified"])

    def test_empty_rows(self):
        self.document["rows"] = []
        self.reject("contain rows")

    def test_missing_row(self):
        self.document["rows"].pop()
        self.reject("rows are missing")

    def test_duplicate_row(self):
        self.document["rows"].append(copy.deepcopy(self.row))
        self.reject("Duplicate")

    def test_wrong_platform(self):
        self.row["platform"] = "Unknown"
        self.reject("Unexpected")

    def test_wrong_client_version(self):
        self.row["client"] = "Unknown"
        self.reject("component versions")

    def test_wrong_server_version(self):
        self.row["server"] = "Unknown"
        self.reject("component versions")

    def test_missing_check(self):
        del self.row["checks"]["cold_restart"]
        self.reject("missing or unexpected")

    def test_missing_feature(self):
        del self.row["features"]["offline_maps"]
        self.reject("missing or unexpected")

    def test_invalid_status(self):
        self.row["status"] = "complete"
        self.reject("invalid row status")

    def test_unexecuted_check_with_evidence(self):
        self.row["checks"]["cold_restart"]["evidence"] = "unexpected"
        self.reject("unexecuted check")

    def test_unexecuted_row_with_results(self):
        self.row["checks"]["cold_restart"] = {
            "status": "passed",
            "evidence": "synthetic-evidence",
        }
        self.reject("unexecuted row")

    def test_valid_blocked_row(self):
        self.mark_blocked(self.row)
        result = self.verify()
        self.assertEqual(result["status_counts"]["blocked"], 1)
        self.assertFalse(result["all_rows_declared_passed"])

    def test_blocked_row_requires_owner(self):
        self.mark_blocked(self.row)
        self.row["owner"] = ""
        self.reject("missing owner")

    def test_blocked_row_requires_retest_condition(self):
        self.mark_blocked(self.row)
        self.row["retest_condition"] = ""
        self.reject("retest_condition")

    def test_blocked_row_cannot_hide_failure(self):
        self.mark_blocked(self.row)
        self.row["checks"]["cold_restart"] = {
            "status": "failed",
            "evidence": "synthetic-failure",
        }
        self.reject("contradictory blocked")

    def test_blocked_row_cannot_contain_only_passes(self):
        self.mark_passed(self.row)
        self.mark_blocked(self.row)
        self.reject("contradictory blocked")

    def test_failed_row_requires_failure(self):
        self.mark_blocked(self.row)
        self.row["status"] = "failed"
        self.reject("no failed check")

    def test_valid_failed_row(self):
        self.mark_blocked(self.row)
        self.row["status"] = "failed"
        self.row["checks"]["cold_restart"] = {
            "status": "failed",
            "evidence": "synthetic-failure",
        }
        result = self.verify()
        self.assertEqual(result["status_counts"]["failed"], 1)
        self.assertFalse(result["release_acceptance_verified"])

    def test_passed_row_requires_complete_checks(self):
        self.row["status"] = "passed"
        self.reject("incomplete")

    def test_passed_check_requires_evidence(self):
        self.mark_passed(self.row)
        self.row["checks"]["cold_restart"]["evidence"] = None
        self.reject("missing evidence")

    def test_physical_device_required(self):
        self.mark_passed(self.row)
        self.row["physical_device"] = False
        self.reject("physical-device")

    def test_invalid_source_commit(self):
        self.mark_passed(self.row)
        self.row["source_commit"] = "latest"
        self.reject("source commit")

    def test_unpinned_server_image(self):
        self.mark_passed(self.row)
        self.row["server_image_digest"] = "latest"
        self.reject("image digest")

    def test_invalid_artifact_checksum(self):
        self.mark_passed(self.row)
        self.row["client_artifact_sha256"] = "unknown"
        self.reject("client_artifact")

    def test_missing_companion_checksum(self):
        self.mark_passed(self.row)
        self.row["companion_artifact_sha256"] = None
        self.reject("companion_artifact")

    def test_duplicate_run_id(self):
        self.mark_passed(self.row)
        self.mark_passed(self.document["rows"][1])
        self.reject("reused run ID")

    def test_declared_passes_do_not_certify_release(self):
        for index, row in enumerate(self.document["rows"]):
            self.mark_passed(row, f"synthetic-run-{index}")

        result = self.verify()

        self.assertEqual(result["status_counts"]["passed"], 8)
        self.assertTrue(result["all_rows_declared_passed"])
        self.assertFalse(result["release_acceptance_verified"])


if __name__ == "__main__":
    unittest.main()
