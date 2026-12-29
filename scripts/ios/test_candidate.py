import json
from pathlib import Path
import plistlib
import tempfile
import unittest
from unittest.mock import patch

from candidate import check
from verify import inspect


class TestFlightTests(unittest.TestCase):
    def setUp(self):
        area = tempfile.TemporaryDirectory()
        self.addCleanup(area.cleanup)
        self.root = Path(area.name)
        self.tag = "v1.5.0-rc.1"
        self.sha = "a" * 40
        self.event = self.root / "release.json"
        self.event.write_text(json.dumps(dict(action="published", release=dict(
            draft=False, prerelease=True, tag_name=self.tag))))
        self.env = dict(GITHUB_REPOSITORY="OpenDataEnsemble/ode", GITHUB_REF_PROTECTED="true",
                        GITHUB_RUN_ATTEMPT="1", GITHUB_REF="refs/tags/" + self.tag,
                        GITHUB_SHA=self.sha, GITHUB_EVENT_NAME="release",
                        GITHUB_EVENT_PATH=str(self.event), FORMULUS_APPROVED_BUILD="116",
                        ODE_TESTFLIGHT_CANDIDATE=self.tag + "@" + self.sha)
        project = self.root / "formulus/ios/Formulus.xcodeproj/project.pbxproj"
        project.parent.mkdir(parents=True)
        project.write_text("CURRENT_PROJECT_VERSION = 116;\n" * 2)
        (self.root / "formulus/package.json").write_text('{"version":"1.5.0"}')

    def test_signing_requires_explicit_approval(self):
        with patch("candidate.subprocess.check_output", return_value=self.sha), \
                patch("candidate.subprocess.run") as run:
            self.assertEqual(check(self.root, self.env), ("1.5.0", "116"))
            self.assertEqual(run.call_args.args[0][-1], "refs/remotes/origin/dev")
            check(self.root, dict(self.env, GITHUB_REF="refs/heads/dev",
                                  GITHUB_EVENT_NAME="workflow_dispatch"))
            for k, v in dict(GITHUB_REPOSITORY="fork/ode", GITHUB_REF_PROTECTED="false",
                             GITHUB_RUN_ATTEMPT="2", GITHUB_REF="refs/heads/topic",
                             GITHUB_EVENT_NAME="pull_request", GITHUB_SHA="b" * 40,
                             FORMULUS_APPROVED_BUILD="112", ODE_TESTFLIGHT_CANDIDATE="").items():
                with self.subTest(k=k), self.assertRaises(ValueError):
                    check(self.root, {**self.env, k: v})
            for field in [dict(draft=True), dict(prerelease=False), dict(tag_name="v1.5.0")]:
                event = json.loads(self.event.read_text())
                event["release"] = dict(draft=False, prerelease=True, tag_name=self.tag) | field
                self.event.write_text(json.dumps(event))
                with self.assertRaises(ValueError):
                    check(self.root, self.env)

    def test_stable(self):
        tag = "v1.5.0"
        env = dict(self.env, GITHUB_REF="refs/tags/" + tag,
                   ODE_TESTFLIGHT_CANDIDATE=tag + "@" + self.sha)
        with patch("candidate.subprocess.check_output", return_value=self.sha), patch("candidate.subprocess.run") as run:
            for flag in (False, True):
                release = dict(tag_name=tag, draft=False, prerelease=flag)
                self.event.write_text(json.dumps(dict(action="published", release=release)))
                if flag:
                    with self.assertRaises(ValueError):
                        check(self.root, env)
                else:
                    self.assertEqual(check(self.root, env), ("1.5.0", "116"))
                    self.assertEqual(run.call_args.args[0][-1], "refs/remotes/origin/main")
                    with self.assertRaises(ValueError):
                        check(self.root, dict(env, ODE_TESTFLIGHT_CANDIDATE=""))

    def test_check_device_payload(self):
        info = dict(CFBundleIdentifier="sample", CFBundleShortVersionString="1.5.0",
                    CFBundleVersion="116", CFBundleExecutable="Formulus", DTPlatformName="iphoneos")
        for item in ["Camera", "LocationWhenInUse", "Microphone", "PhotoLibrary"]:
            info["NS" + item + "UsageDescription"] = "Test"
        (self.root / "PrivacyInfo.xcprivacy").write_bytes(plistlib.dumps(
            dict(NSPrivacyAccessedAPITypes=["sample"])))
        (self.root / "main.jsbundle").write_text("sample")
        (self.root / "formplayer_dist").mkdir()
        page = self.root / "formplayer_dist/index.html"
        page.write_text("sample")
        path = self.root / "Info.plist"
        path.write_bytes(plistlib.dumps(info))
        inspect(self.root, "1.5.0", "116", "sample")
        for key in ("CFBundleVersion", "NSCameraUsageDescription", "DTPlatformName", "CFBundleIdentifier"):
            path.write_bytes(plistlib.dumps({**info, key: ""}))
            with self.assertRaises(ValueError):
                inspect(self.root, "1.5.0", "116", "sample")
        path.write_bytes(plistlib.dumps(info))
        page.write_text("")
        with self.assertRaises(ValueError):
            inspect(self.root, "1.5.0", "116", "sample")
