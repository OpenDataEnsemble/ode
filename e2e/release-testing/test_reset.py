"""Regression coverage for protected repository reset rehearsals."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from reset import (
    rehearse,
    reset_attempt_exists,
    stable_records,
    verify_expected,
)


def observation(identifier, value, author="field-user"):
    return {
        "observation_id": identifier,
        "form_type": "release-test",
        "form_version": 1,
        "data": {"value": value},
        "deleted": False,
        "author": author,
        "device_id": "synthetic-device",
    }


class StableRecordTests(unittest.TestCase):
    def test_ignores_sync_metadata(self):
        first = observation("obs-1", 10, "device-a")
        second = observation("obs-1", 10, "device-b")

        self.assertEqual(
            stable_records({"records": [first]}),
            stable_records({"records": [second]}),
        )

    def test_preserves_authored_content(self):
        original = observation("obs-1", 10)
        modified = observation("obs-1", 20)

        self.assertNotEqual(
            stable_records({"records": [original]}),
            stable_records({"records": [modified]}),
        )


class VerifyExpectedTests(unittest.TestCase):
    def setUp(self):
        self.records = [
            observation("obs-1", 10),
            observation("obs-2", 20),
        ]

        self.originals = {
            "attachment-1": {
                "bytes": 10,
                "sha256": "a" * 64,
            }
        }

        self.snapshot = {
            "records": self.records.copy(),
            "attachments": self.originals.copy(),
        }

    def test_accepts_matching_fixture(self):
        verify_expected(
            self.snapshot,
            self.records,
            self.originals,
        )

    def test_rejects_modified_observation(self):
        modified = [
            observation("obs-1", 999),
            observation("obs-2", 20),
        ]

        with self.assertRaisesRegex(
            ValueError, "Stored observations"
        ):
            verify_expected(
                self.snapshot,
                modified,
                self.originals,
            )

    def test_rejects_missing_attachment(self):
        with self.assertRaisesRegex(
            ValueError, "Stored attachments"
        ):
            verify_expected(
                self.snapshot,
                self.records,
                {},
            )

    def test_rejects_modified_attachment_hash(self):
        modified = {
            "attachment-1": {
                "bytes": 10,
                "sha256": "b" * 64,
            }
        }

        with self.assertRaisesRegex(
            ValueError, "Stored attachments"
        ):
            verify_expected(
                self.snapshot,
                self.records,
                modified,
            )


class RehearsalGuardTests(unittest.TestCase):
    def setUp(self):
        self.target = Path("/tmp/release-target")
        self.control = Path("/tmp/release-control")
        self.fixture = Path("/tmp/release-fixture")

        self.target_metadata = {"run_id": "target-run"}
        self.control_metadata = {"run_id": "control-run"}

    @patch("reset.replay_records")
    @patch("reset.verify_pair")
    def test_rejects_wrong_target_confirmation(
        self, verify_pair_mock, replay_mock
    ):
        verify_pair_mock.return_value = (
            self.target_metadata,
            self.control_metadata,
        )

        with self.assertRaisesRegex(
            ValueError, "confirmation does not match"
        ):
            rehearse(
                self.target,
                self.control,
                self.fixture,
                1,
                "wrong-run",
            )

        replay_mock.assert_not_called()

    @patch("reset.replay_records")
    @patch("reset.verify_pair")
    def test_rejects_invalid_generation(
        self, verify_pair_mock, replay_mock
    ):
        verify_pair_mock.return_value = (
            self.target_metadata,
            self.control_metadata,
        )

        with self.assertRaisesRegex(
            ValueError, "Invalid repository generation"
        ):
            rehearse(
                self.target,
                self.control,
                self.fixture,
                0,
                "target-run",
            )

        replay_mock.assert_not_called()


class ResetJournalTests(unittest.TestCase):
    """Protect reset attempts from accidental repetition."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.journal = self.directory / "reset-attempt-1.json"

    def test_missing_journal_allows_first_attempt(self):
        self.assertFalse(reset_attempt_exists(self.journal))

    def test_existing_journal_blocks_second_attempt(self):
        self.journal.write_text("{}")
        self.assertTrue(reset_attempt_exists(self.journal))

    def test_dangling_journal_symlink_blocks_second_attempt(self):
        self.journal.symlink_to(
            self.directory / "missing-journal.json"
        )
        self.assertFalse(self.journal.exists())
        self.assertTrue(reset_attempt_exists(self.journal))

    def test_existing_journal_is_not_overwritten(self):
        self.journal.write_text('{"original": true}')
        with self.assertRaises(FileExistsError):
            from configure import write_private
            write_private(self.journal, '{"replacement": true}')
        self.assertEqual(
            self.journal.read_text(),
            '{"original": true}',
        )



class ResetApiFailureTests(unittest.TestCase):
    """Ensure ambiguous reset outcomes never trigger automatic retries."""

    def run_failed_reset(self, status, response):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            target = root / "target"
            control = root / "control"
            target.mkdir()
            control.mkdir()

            target_metadata = {
                "run_id": "target-run",
                "endpoint": "http://127.0.0.1:18155",
            }
            control_metadata = {
                "run_id": "control-run",
                "endpoint": "http://127.0.0.1:18156",
            }

            records_a = [
                observation(f"target-{i}", i)
                for i in range(5)
            ]
            records_b = [
                observation(f"control-{i}", i)
                for i in range(5)
            ]

            before = {
                "observation_count": 5,
                "users": ["release-admin"],
                "bundles": ["synthetic-bundle"],
                "attachments": {},
            }
            control_before = {
                "observation_count": 5,
                "users": ["release-admin"],
                "bundles": ["synthetic-bundle"],
                "attachments": {},
            }

            client = Mock()
            client.endpoint = target_metadata["endpoint"]
            client.request.return_value = (status, response)

            with (
                patch(
                    "reset.verify_pair",
                    return_value=(target_metadata, control_metadata),
                ),
                patch(
                    "reset.replay_records",
                    side_effect=[
                        (records_a, {}),
                        (records_b, {}),
                    ],
                ),
                patch("reset.load_fixture", return_value={}),
                patch(
                    "reset.snapshot",
                    side_effect=[before, control_before],
                ) as snapshot_mock,
                patch("reset.verify_expected"),
                patch("reset.connect", return_value=(client, "synthetic-token")),
            ):
                with self.assertRaisesRegex(
                    ValueError, "Do not retry automatically"
                ):
                    rehearse(
                        target,
                        control,
                        root / "fixture",
                        1,
                        "target-run",
                    )

            client.request.assert_called_once_with(
                "POST",
                "/api/admin/repository/reset",
                {"confirm": "RESET_REPOSITORY"},
                "synthetic-token",
            )

            self.assertEqual(snapshot_mock.call_count, 2)

            attempt = target / "reset-attempt-1.json"
            self.assertTrue(attempt.is_file())

            self.assertFalse(
                (target / "reset-empty-2.json").exists()
            )
            self.assertFalse(
                (target / "reset-complete-2.json").exists()
            )

    def test_http_failure_is_not_retried(self):
        self.run_failed_reset(503, None)

    def test_unexpected_generation_is_not_retried(self):
        self.run_failed_reset(
            200,
            {"repository_generation": 999},
        )


class SuccessfulResetLifecycleTests(unittest.TestCase):
    """Verify the complete reset and restoration orchestration."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.target = root / "target"
        self.control = root / "control"
        self.fixture = root / "fixture"
        self.target.mkdir()
        self.control.mkdir()

    def test_successful_reset_restores_fixture_and_preserves_control(self):
        target = self.target
        control = self.control
        fixture = self.fixture

        target_metadata = {
            "run_id": "target-run",
            "endpoint": "http://127.0.0.1:18155",
        }
        control_metadata = {
            "run_id": "control-run",
            "endpoint": "http://127.0.0.1:18156",
        }

        target_records = [
            observation(f"target-{i}", i)
            for i in range(5)
        ]
        control_records = [
            observation(f"control-{i}", i)
            for i in range(5)
        ]

        originals = {
            "attachment-1": {
                "bytes": 10,
                "sha256": "a" * 64,
            }
        }

        before = {
            "observation_count": 5,
            "current_version": 7,
            "records": target_records,
            "attachments": originals,
            "users": ["release-admin"],
            "bundles": ["synthetic-bundle"],
        }

        control_before = {
            "observation_count": 5,
            "current_version": 7,
            "records": control_records,
            "attachments": {},
            "users": ["release-admin"],
            "bundles": ["synthetic-bundle"],
        }

        empty = {
            "observation_count": 0,
            "current_version": 1,
            "records": [],
            "attachments": {},
            "users": before["users"],
            "bundles": before["bundles"],
        }

        restored = {
            "observation_count": 5,
            "current_version": 1,
            "records": target_records,
            "attachments": originals,
            "users": before["users"],
            "bundles": before["bundles"],
        }

        client = Mock()
        client.endpoint = target_metadata["endpoint"]
        client.request.return_value = (
            200,
            {"repository_generation": 2},
        )

        snapshots = [
            before,
            control_before,
            empty,
            control_before,
            restored,
            control_before,
        ]

        with (
            patch(
                "reset.verify_pair",
                return_value=(target_metadata, control_metadata),
            ) as verify_pair_mock,
            patch(
                "reset.replay_records",
                side_effect=[
                    (target_records, originals),
                    (control_records, {}),
                ],
            ),
            patch("reset.load_fixture", return_value={}),
            patch("reset.snapshot", side_effect=snapshots) as snapshot_mock,
            patch("reset.verify_expected") as expected_mock,
            patch("reset.connect", return_value=(client, "synthetic-token")),
            patch("reset.binary_request", return_value=(404, None)) as binary_mock,
            patch("reset.seed") as seed_mock,
            patch("reset.write_private") as journal_mock,
        ):
            report = rehearse(
                target,
                control,
                fixture,
                1,
                "target-run",
            )

        client.request.assert_called_once_with(
            "POST",
            "/api/admin/repository/reset",
            {"confirm": "RESET_REPOSITORY"},
            "synthetic-token",
        )

        seed_mock.assert_called_once_with(
            target,
            fixture,
            "A",
            2,
            1,
        )

        self.assertEqual(binary_mock.call_count, 1)
        self.assertEqual(snapshot_mock.call_count, 6)
        self.assertEqual(verify_pair_mock.call_count, 3)
        self.assertEqual(expected_mock.call_count, 3)
        self.assertEqual(journal_mock.call_count, 3)

        self.assertEqual(report["source_generation"], 1)
        self.assertEqual(report["restored_generation"], 2)
        self.assertEqual(report["target_observations_before"], 5)
        self.assertEqual(report["target_observations_after_reset"], 0)
        self.assertEqual(report["target_observations_restored"], 5)

        self.assertTrue(report["observation_identities_preserved"])
        self.assertTrue(report["attachment_identities_preserved"])
        self.assertTrue(report["accounts_preserved"])
        self.assertTrue(report["bundle_inventory_preserved"])
        self.assertTrue(report["control_unchanged_after_reset"])
        self.assertTrue(report["control_unchanged_after_restore"])
        self.assertFalse(report["credentials_included"])
        self.assertFalse(report["physical_device_test"])

        self.assertEqual(
            report["control_observations"],
            5,
        )



class ResetRecoveryGuardTests(unittest.TestCase):
    """Ensure incomplete recovery never produces completion evidence."""

    def run_recovery_failure(
        self,
        failure,
        changed_control=False,
    ):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            target = root / "target"
            control = root / "control"
            target.mkdir()
            control.mkdir()

            target_metadata = {
                "run_id": "target-run",
                "endpoint": "http://127.0.0.1:18155",
            }
            control_metadata = {
                "run_id": "control-run",
                "endpoint": "http://127.0.0.1:18156",
            }

            records = [
                observation(f"target-{i}", i)
                for i in range(5)
            ]

            control_records = [
                observation(f"control-{i}", i)
                for i in range(5)
            ]

            users = ["release-admin"]
            bundles = ["synthetic-bundle"]

            before = {
                "observation_count": 5,
                "current_version": 7,
                "records": records,
                "attachments": {},
                "users": users,
                "bundles": bundles,
            }

            control_before = {
                "observation_count": 5,
                "current_version": 7,
                "records": control_records,
                "attachments": {},
                "users": users,
                "bundles": bundles,
            }

            empty = {
                "observation_count": 0,
                "current_version": 1,
                "records": [],
                "attachments": {},
                "users": users,
                "bundles": bundles,
            }

            restored = {
                "observation_count": 5,
                "current_version": 1,
                "records": records,
                "attachments": {},
                "users": users,
                "bundles": bundles,
            }

            changed_restored = {
                **restored,
                "records": [
                    observation(
                        "target-0",
                        999,
                    ),
                    *records[1:],
                ],
            }

            changed_control = {
                **control_before,
                "observation_count": 4,
            }

            final_control = (
                changed_control
                if changed_control
                else control_before
            )

            snapshots = [
                before,
                control_before,
                empty,
                control_before,
                changed_restored if failure == "content"
                else restored,
                final_control,
            ]

            client = Mock()
            client.endpoint = target_metadata["endpoint"]
            client.request.return_value = (
                200,
                {"repository_generation": 2},
            )

            seed_mock = Mock()

            if failure == "seed":
                seed_mock.side_effect = RuntimeError(
                    "Synthetic restoration failure"
                )

            with (
                patch(
                    "reset.verify_pair",
                    return_value=(target_metadata, control_metadata),
                ),
                patch(
                    "reset.replay_records",
                    side_effect=[
                        (records, {}),
                        (control_records, {}),
                    ],
                ),
                patch("reset.load_fixture", return_value={}),
                patch("reset.snapshot", side_effect=snapshots),
                patch("reset.connect", return_value=(
                    client, "synthetic-token"
                )),
                patch("reset.binary_request", return_value=(404, None)),
                patch("reset.seed", seed_mock),
                patch("reset.write_private") as journal,
            ):
                with self.assertRaises(
                    (ValueError, RuntimeError)
                ):
                    rehearse(
                        target,
                        control,
                        root / "fixture",
                        1,
                        "target-run",
                    )

            seed_calls = seed_mock.call_count

            if failure == "seed":
                self.assertEqual(seed_calls, 1)
            else:
                self.assertEqual(seed_calls, 1)

            journal_paths = [
                str(call.args[0])
                for call in journal.call_args_list
            ]

            self.assertTrue(
                any("reset-attempt-1.json" in p for p in journal_paths)
            )

            self.assertFalse(
                any("reset-complete-2.json" in p for p in journal_paths)
            )

            if failure == "control":
                self.assertEqual(
                    journal_paths.count(
                        str(target / "reset-empty-2.json")
                    ),
                    1,
                )

    def test_failed_fixture_restoration_has_no_completion(self):
        self.run_recovery_failure("seed")

    def test_modified_restored_observations_are_rejected(self):
        self.run_recovery_failure("content")

    def test_changed_control_environment_blocks_completion(self):
        self.run_recovery_failure("control")



if __name__ == "__main__":
    unittest.main()
