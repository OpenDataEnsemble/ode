"""Regression coverage for synthetic account retirement."""

import json
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock

from accounts import (
    ACCOUNT_ROLES,
    begin_setup_retirement,
    expected_roles,
    provision,
    retire_setup,
    setup_retirement_started,
    verify_permissions,
)


class AccountLifecycleTests(unittest.TestCase):
    """Ensure retired setup credentials cannot be reused."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)

        self.directory = Path(self.temp.name)

        self.accounts = {
            username: {
                "role": role,
                "password": "synthetic-test-password",
            }
            for username, role in ACCOUNT_ROLES.items()
        }

        self.client = Mock()

    def test_new_run_includes_setup_administrator(self):
        self.assertFalse(
            setup_retirement_started(self.directory)
        )

        self.assertEqual(
            expected_roles(self.directory),
            ACCOUNT_ROLES,
        )

    def test_retirement_marker_is_private(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        marker = self.directory / "setup-retirement.json"

        self.assertEqual(
            stat.S_IMODE(marker.stat().st_mode),
            0o600,
        )

        state = json.loads(marker.read_text())

        self.assertEqual(state["run_id"], "test-run")
        self.assertFalse(state["setup_recreation_allowed"])
        self.assertFalse(state["session_revocation_verified"])

    def test_retirement_marker_cannot_be_overwritten(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        with self.assertRaises(ValueError):
            begin_setup_retirement(
                self.directory, "test-run"
            )

    def test_retirement_excludes_setup_role(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        self.assertNotIn(
            "release-setup",
            expected_roles(self.directory),
        )

        self.assertEqual(
            len(expected_roles(self.directory)),
            3,
        )

    def test_provisioning_rejected_before_api_calls(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        with self.assertRaises(ValueError):
            provision(
                self.directory,
                self.client,
                "synthetic-token",
            )

        self.assertEqual(self.client.mock_calls, [])

    def test_existing_rehearsal_journal_blocks_provisioning(self):
        marker = (
            self.directory
            / "administrator-retirement-attempt.json"
        )

        marker.write_text("{}")

        with self.assertRaises(ValueError):
            provision(
                self.directory,
                self.client,
                "synthetic-token",
            )

        self.assertEqual(self.client.mock_calls, [])

    def test_dangling_marker_symlink_blocks_provisioning(self):
        marker = self.directory / "setup-retirement.json"

        marker.symlink_to(
            self.directory / "missing-marker"
        )

        self.assertTrue(
            setup_retirement_started(self.directory)
        )

        with self.assertRaises(ValueError):
            provision(
                self.directory,
                self.client,
                "synthetic-token",
            )

        self.assertEqual(self.client.mock_calls, [])

    def test_retired_run_verifies_remaining_field_accounts(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        self.client.users.return_value = {
            "release-admin": "admin",
            **expected_roles(self.directory),
        }

        self.client.login.return_value = "synthetic-token"
        self.client.request.return_value = (403, None)

        results = verify_permissions(
            self.client,
            "synthetic-admin-token",
            self.accounts,
            self.directory,
        )

        self.assertEqual(len(results), 3)
        self.assertEqual(self.client.login.call_count, 3)

        self.assertTrue(
            all(result["passed"] for result in results)
        )

    def test_incomplete_retirement_is_rejected(self):
        begin_setup_retirement(
            self.directory, "test-run"
        )

        self.client.users.return_value = {
            "release-admin": "admin",
            **ACCOUNT_ROLES,
        }

        with self.assertRaises(ValueError):
            verify_permissions(
                self.client,
                "synthetic-admin-token",
                self.accounts,
                self.directory,
            )

        self.client.login.assert_not_called()

    def test_deletion_does_not_claim_session_revocation(self):
        self.client.users.side_effect = [
            {
                "release-admin": "admin",
                "release-setup": "admin",
            },
            {
                "release-admin": "admin",
            },
        ]

        self.client.request.return_value = (401, None)

        report = retire_setup(
            self.client,
            "synthetic-admin-token",
            self.accounts,
        )

        self.assertTrue(report["setup_account_removed"])
        self.assertFalse(report["session_revocation_verified"])
        self.assertTrue(report["signing_key_rotation_required"])

        self.client.delete_setup.assert_called_once_with(
            "synthetic-admin-token"
        )


if __name__ == "__main__":
    unittest.main()
