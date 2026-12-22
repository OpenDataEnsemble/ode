from datetime import datetime, timedelta
import hashlib
import json
from pathlib import Path
import plistlib
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import apple_bundle

from apple_bundle import entitlements
from apple_version import BUNDLE, build_number, check_source, prepare, version_for


class VersionTests(unittest.TestCase):
    def test_beta_floor_and_roll_forward(self):
        for source, expected in [("1.4.0", "1.4.1"), ("1.4.1", "1.4.1"),
                                 ("1.5.0", "1.5.0"), ("1.10.0", "1.10.0")]:
            self.assertEqual(version_for("refs/heads/dev", source, "1.4.1"), expected)

    def test_exact_tag_ignores_beta(self):
        self.assertEqual(version_for("refs/tags/v1.5.0", "1.5.0", "1.6.0"), "1.5.0")
        for ref in ["refs/heads/main", "refs/tags/v1.5.0-rc.1", "refs/tags/v1.4.0"]:
            with self.assertRaises(ValueError):
                version_for(ref, "1.5.0", "1.4.1")

    def test_release_requires_the_published_tag_on_main(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)

            def git(*args):
                return subprocess.check_output(
                    ["git", "-c", "user.name=Test", "-c", "user.email=test@example.org", *args],
                    cwd=root, text=True).strip()

            git("init", "-q", "-b", "main")
            git("commit", "-q", "--allow-empty", "-m", "Release")
            sha = git("rev-parse", "HEAD")
            git("tag", "-a", "v1.5.0", "-m", "Release")
            git("commit", "-q", "--allow-empty", "-m", "Later work")
            git("update-ref", "refs/remotes/origin/main", "HEAD")
            git("checkout", "-q", "--detach", sha)
            event = root / "event.json"
            env = dict(GITHUB_EVENT_NAME="release", GITHUB_EVENT_PATH=str(event),
                       GITHUB_RUN_ATTEMPT="1", GITHUB_SHA=sha, GITHUB_REF="refs/tags/v1.5.0")
            release = dict(tag_name="v1.5.0", draft=False, prerelease=False)

            def publish(action="published", **overrides):
                event.write_text(json.dumps(dict(action=action, release={**release, **overrides})))

            for changes in [dict(draft=True), dict(prerelease=True), dict(action="edited"),
                            dict(tag_name="v1.5.1")]:
                with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, "published"):
                    publish(**changes)
                    check_source(root, env)

            publish()
            self.assertEqual(check_source(root, env), sha)
            with self.assertRaisesRegex(ValueError, "first run"):
                check_source(root, dict(env, GITHUB_RUN_ATTEMPT="2"))
            with self.assertRaisesRegex(ValueError, "Wrong source"):
                check_source(root, dict(env, GITHUB_SHA="b" * 40))

            # A commit made after branching from main is not yet part of main.
            git("commit", "-q", "--allow-empty", "-m", "Unmerged")
            env["GITHUB_SHA"] = git("rev-parse", "HEAD")
            with self.assertRaisesRegex(ValueError, "no longer points"):
                check_source(root, env)
            git("tag", "v1.5.1")
            env["GITHUB_REF"] = "refs/tags/v1.5.1"
            publish(tag_name="v1.5.1")
            for kind in ("release", "workflow_dispatch"):
                with self.subTest(kind=kind), self.assertRaisesRegex(ValueError, "on main"):
                    check_source(root, dict(env, GITHUB_EVENT_NAME=kind))

    def test_invalid_versions(self):
        for value in ["1.4", "1.4.1-beta", "1.04.1", "1.4.1+3", ""]:
            with self.assertRaises(ValueError):
                version_for("refs/heads/dev", "1.4.0", value)

    def test_build_sequence(self):
        self.assertEqual([build_number(n, 30) for n in (1, 2)], ["31", "32"])
        for args in [(0, 0), (1, -1), (9999, 1)]:
            with self.assertRaises(ValueError):
                build_number(*args)

    def test_staged_checkout(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            paths = ["src-tauri/tauri.conf.json", "package.json", "src-tauri/Cargo.toml",
                     "src-tauri/Cargo.lock", "src/lib/synkConstants.ts", "testflight-version.txt"]
            for name in paths:
                (root / name).parent.mkdir(exist_ok=True, parents=True)
                shutil.copyfile(name, root / name)
            (root / paths[-1]).write_text("99.0.0")
            data = prepare(root, "refs/heads/dev", "a" * 40, 6, 1)
            self.assertEqual(data["build"], "7")
            self.assertEqual(data["commit"], "a" * 40)
            for name in paths[:-1]:
                self.assertIn("99.0.0", (root / name).read_text())
            (root / "package.json").write_text(json.dumps({"version": "0.0.1"}))
            with self.assertRaisesRegex(ValueError, "mismatch"):
                prepare(root, "refs/heads/dev", "a" * 40, 7, 1)


class SigningTests(unittest.TestCase):
    def setUp(self):
        self.team = "ABCDE12345"
        self.cert = hashlib.sha1(b"test").hexdigest()
        self.profile = {
            "Platform": ["OSX"], "TeamIdentifier": [self.team],
            "ApplicationIdentifierPrefix": [self.team],
            "DeveloperCertificates": [b"test"],
            "ExpirationDate": datetime.now() + timedelta(days=5),
            "Entitlements": {"com.apple.application-identifier": self.team + "." + BUNDLE,
                             "com.apple.developer.team-identifier": self.team,
                             "beta-reports-active": True, "other": True},
        }

    def test_minimal_entitlements(self):
        result = entitlements(self.profile, self.team, self.cert)
        self.assertTrue(result["com.apple.security.app-sandbox"])
        self.assertTrue(result["beta-reports-active"])
        self.assertNotIn("other", result)

    def test_signed_bundle_permissions(self):
        with tempfile.TemporaryDirectory() as tmp:
            app = Path(tmp) / "ODE Desktop.app"
            contents = app / "Contents"
            binary = contents / "MacOS/odedesktop"
            signature = contents / "_CodeSignature/CodeResources"
            profile = contents / "embedded.provisionprofile"
            for directory in (app, contents, binary.parent, signature.parent):
                directory.mkdir()
                directory.chmod(0o755)
            for path in (binary, signature, profile):
                path.touch()
                path.chmod(0o755 if path == binary else 0o644)
            apple_bundle.check_permissions(app)
            for path, mode in [(profile, 0o600), (signature, 0o640), (binary, 0o744),
                               (contents, 0o744), (app, 0o700)]:
                with self.subTest(path=path):
                    original = path.stat().st_mode & 0o777
                    path.chmod(mode)
                    with self.assertRaisesRegex(ValueError, f"{mode:04o} on .*{path.name}"):
                        apple_bundle.check_permissions(app)
                    path.chmod(original)

    def test_reject_modified_app_and_unexpected_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            contents = Path(tmp) / "Desktop.app/Contents"
            binaries = contents / "MacOS"
            binaries.mkdir(parents=True)
            (binaries / "desktop").touch()
            plist = contents / "Info.plist"
            plist.write_bytes(plistlib.dumps(dict(CFBundleIdentifier=BUNDLE,
                CFBundleShortVersionString="1.4.1", CFBundleExecutable="desktop")))
            record = dict(version="1.4.1", build="22", commit="b" * 40, run_id="456")
            with patch.object(apple_bundle, "APP", contents), \
                    patch.object(Path, "read_text", return_value=json.dumps(record)), \
                    patch.object(subprocess, "run") as run:
                apple_bundle.inspect(True)
                apple_bundle.inspect(False)
                run.assert_called_with(["lipo", binaries / "desktop", "-verify_arch",
                                        "arm64", "x86_64"], check=True)
                props = plistlib.loads(plist.read_bytes())
                props["ODEGitCommit"] = "c" * 40
                plist.write_bytes(plistlib.dumps(props))
                with self.assertRaisesRegex(ValueError, "record mismatch"):
                    apple_bundle.inspect(False)
                (binaries / "ode").touch()
                with self.assertRaisesRegex(ValueError, "CLI"):
                    apple_bundle.inspect(True)

    def test_wrong_profile(self):
        for override in [{"Platform": ["iOS"]}, {"TeamIdentifier": ["OTHER"]},
                         {"ExpirationDate": datetime(2001, 1, 1)}, {"ProvisionedDevices": []},
                         {"DeveloperCertificates": [b"other"]}, {"ProvisionsAllDevices": True}]:
            with self.assertRaises(ValueError):
                entitlements({**self.profile, **override}, self.team, self.cert)
        self.profile["Entitlements"]["com.apple.application-identifier"] = self.team + ".*"
        with self.assertRaises(ValueError):
            entitlements(self.profile, self.team, self.cert)

    def test_team_configuration_before_keychain_access(self):
        # No API key: a valid team reaches the next required input and stops there.
        context = dict(GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_RUN_ATTEMPT="1",
                       GITHUB_REF="refs/heads/dev", ACTION_MODE="upload",
                       GITHUB_REF_PROTECTED="true", GITHUB_REPOSITORY="OpenDataEnsemble/ode",
                       STORE_APP_P12="fixture", STORE_APP_PASSWORD="fixture",
                       STORE_INSTALLER_P12="fixture", STORE_INSTALLER_PASSWORD="fixture",
                       STORE_PROFILE="fixture")
        for variable, secret, expected in [
            ("", "", b"Set STORE_TEAM_ID"),
            ("short", "", b"Invalid STORE_TEAM_ID"),
            ("A123456789", "B123456789", b"differs between"),
            ("A123456789", "", b"Missing team API private key"),
            ("", "A123456789", b"Missing team API private key"),
            ("A123456789", "A123456789", b"Missing team API private key"),
        ]:
            result = subprocess.run(["/bin/bash", "scripts/submit-testflight.sh"],
                                    env=dict(context, STORE_TEAM_ID=variable,
                                             STORE_TEAM_ID_SECRET=secret), capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(expected, result.stderr)
            self.assertNotIn(b"A123456789", result.stderr)

    def test_signing_contexts_before_keychain_access(self):
        context = dict(GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_RUN_ATTEMPT="1",
                       GITHUB_REF="refs/heads/dev", ACTION_MODE="upload",
                       GITHUB_REF_PROTECTED="true", GITHUB_REPOSITORY="OpenDataEnsemble/ode")
        tag = "refs/tags/v1.5.0"
        allowed = [{}, dict(ACTION_MODE="diagnose"), dict(ACTION_MODE="validate"),
                   dict(GITHUB_REF=tag), dict(GITHUB_REF=tag, ACTION_MODE="validate"),
                   dict(GITHUB_EVENT_NAME="release", GITHUB_REF=tag)]
        denied = [dict(GITHUB_EVENT_NAME="pull_request"), dict(GITHUB_RUN_ATTEMPT="2"),
                  dict(GITHUB_EVENT_NAME="release"), dict(GITHUB_EVENT_NAME="push", GITHUB_REF=tag),
                  dict(GITHUB_EVENT_NAME="release", GITHUB_REF=tag, ACTION_MODE="validate"),
                  dict(GITHUB_EVENT_NAME="release", GITHUB_REF=tag, GITHUB_RUN_ATTEMPT="2"),
                  dict(GITHUB_EVENT_NAME="release", GITHUB_REF=tag, GITHUB_REPOSITORY="fork/ode"),
                  dict(GITHUB_REF="refs/heads/topic"), dict(GITHUB_REF="refs/heads/main"),
                  dict(GITHUB_REF=tag + "-rc.1"), dict(GITHUB_REF=tag, ACTION_MODE="diagnose"),
                  dict(ACTION_MODE="build"), dict(ACTION_MODE="unknown"),
                  dict(GITHUB_REF_PROTECTED="false"), dict(GITHUB_REPOSITORY="fork/ode")]
        for override in allowed + denied:
            with self.subTest(override=override):
                result = subprocess.run(["/bin/bash", "scripts/submit-testflight.sh"],
                                        env={**context, **override}, capture_output=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(b"Missing Apple Distribution" in result.stderr, override in allowed)


if __name__ == "__main__":
    unittest.main()
