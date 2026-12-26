import copy
import importlib.util
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).with_name("check-candidate-attachment-evidence.py")
SPEC = importlib.util.spec_from_file_location("candidate_evidence", SCRIPT)
evidence = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(evidence)


class CandidateEvidenceTest(unittest.TestCase):
    def setUp(self):
        run = {
            "head_sha": "a" * 40,
            "conclusion": "success",
            "passed_tests": 3,
            "run_url": "https://github.com/OpenDataEnsemble/ode/actions/runs/123/job/456",
        }
        self.record = {
            "candidate_commit": "a" * 40,
            "server_contract": run.copy(),
            "formulus_retry": run.copy(),
        }

    def test_accepts_both_suites_from_the_same_workflow(self):
        self.assertEqual(evidence.validate(self.record), [])

    def test_requires_both_suites(self):
        del self.record["formulus_retry"]
        self.assertIn("formulus_retry: result is missing", evidence.validate(self.record))

    def test_rejects_invalid_or_stale_evidence_for_either_suite(self):
        invalid = (
            ("head_sha", "b" * 40, "run commit differs"),
            ("run_url", "https://github.com/Grace256c/ode/actions/runs/123", "upstream"),
            ("conclusion", "skipped", "suite must have passed"),
            ("conclusion", "failure", "suite must have passed"),
            ("passed_tests", 0, "nonzero passing test count"),
            ("passed_tests", True, "nonzero passing test count"),
            ("passed_tests", "3", "nonzero passing test count"),
        )
        for suite in evidence.SUITES:
            for key, value, expected in invalid:
                with self.subTest(suite=suite, key=key, value=value):
                    record = copy.deepcopy(self.record)
                    record[suite][key] = value
                    self.assertTrue(any(
                        error.startswith(suite) and expected in error
                        for error in evidence.validate(record)
                    ))

    def test_requires_full_candidate_commit(self):
        self.record["candidate_commit"] = "abc"
        self.assertIn("full lowercase Git commit SHA", evidence.validate(self.record)[0])

    def test_invalid_json_fails_the_cli(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "record.json"
            path.write_text("{", encoding="utf-8")
            result = subprocess.run(
                [sys.executable, SCRIPT, path], capture_output=True, text=True
            )
        self.assertEqual(result.returncode, 1)
        self.assertIn("Cannot read evidence", result.stderr)


if __name__ == "__main__":
    unittest.main()
