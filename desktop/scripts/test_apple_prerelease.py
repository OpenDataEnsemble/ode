import json
from pathlib import Path
import subprocess
import tempfile
import unittest

from apple_version import check_source, prepare


class CandidateTests(unittest.TestCase):
    def test_only_the_reviewed_dev_commit_can_use_a_prerelease_tag(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def git(*args):
                return subprocess.check_output(
                    ["git", "-c", "user.name=Test", "-c", "user.email=test@example.org", *args],
                    cwd=root, text=True).strip()

            git("init", "-q", "-b", "dev")
            git("commit", "-q", "--allow-empty", "-m", "Candidate")
            sha = git("rev-parse", "HEAD")
            git("update-ref", "refs/remotes/origin/dev", sha)
            event = root / "event.json"
            for stage in ("alpha", "beta", "rc"):
                tag = "v1.5.0-" + stage + ".1"
                git("tag", tag)
                env = dict(GITHUB_REPOSITORY="OpenDataEnsemble/ode", GITHUB_EVENT_NAME="release",
                           GITHUB_EVENT_PATH=str(event), GITHUB_REF_PROTECTED="true",
                           GITHUB_REF="refs/tags/" + tag, GITHUB_RUN_ATTEMPT="1",
                           GITHUB_SHA=sha, ODE_TESTFLIGHT_CANDIDATE=tag + "@" + sha)
                event.write_text(json.dumps(dict(action="published", release=dict(
                    tag_name=tag, draft=False, prerelease=True))))
                self.assertEqual(check_source(root, env), sha)
                for change in (dict(GITHUB_REF_PROTECTED="false"), dict(GITHUB_RUN_ATTEMPT="2"),
                               dict(GITHUB_REPOSITORY="fork/ode"), dict(ODE_TESTFLIGHT_CANDIDATE=""),
                               dict(GITHUB_EVENT_NAME="workflow_dispatch")):
                    with self.assertRaises(ValueError):
                        check_source(root, dict(env, **change))
            git("update-ref", "-d", "refs/remotes/origin/dev")
            with self.assertRaisesRegex(ValueError, "on dev"):
                check_source(root, env)

    def test_candidate_cannot_inherit_an_unrelated_desktop_version(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "src-tauri").mkdir()
            (root / "src-tauri/tauri.conf.json").write_text(json.dumps({
                "identifier": "org.opendataensemble.custodian", "version": "1.4.0"}))
            (root / "testflight-version.txt").write_text("1.5.0")
            with self.assertRaisesRegex(ValueError, "matching Desktop"):
                prepare(root, "refs/tags/v1.5.0-rc.1", "a" * 40, 1, 0)
