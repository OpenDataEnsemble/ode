
import hashlib
import unittest
from unittest.mock import Mock
from play_open import verify, submit

TAG = "v1.5.0-rc.2"
SHA = "a" * 40
DATA = b"sample"
HASH = hashlib.sha256(DATA).hexdigest()

GRADLE = 'applicationId = "org.opendataensemble.formulus"\nversionCode = 120\nversionName = "1.5.0"'

ENV = dict(
    GITHUB_REF_NAME=TAG,
    GITHUB_SHA=SHA,
    GITHUB_REPOSITORY="OpenDataEnsemble/ode",
    GITHUB_EVENT_NAME="release",
    GITHUB_RUN_ATTEMPT="1",
    GITHUB_REF_PROTECTED="true",
    GITHUB_REF="refs/tags/" + TAG,
    PLAY_CANDIDATE=TAG + "@" + SHA,
    PLAY_BUILD="120",
    PLAY_MODE="draft"
)

RELEASE = dict(
    tag_name=TAG,
    prerelease=True,
    draft=False,
    assets=[
        dict(name="app-release.aab", digest="sha256:" + HASH)
    ]
)


class PlayTests(unittest.TestCase):
    def test_candidate(self):
        self.assertEqual(verify(ENV, RELEASE, GRADLE, DATA), HASH)

        for key, value in dict(
            GITHUB_REF_PROTECTED="false",
            PLAY_CANDIDATE="wrong",
            PLAY_BUILD="121",
            GITHUB_RUN_ATTEMPT="2",
            GITHUB_REPOSITORY="fork/ode",
            PLAY_MODE="production",
            GITHUB_EVENT_NAME="pull_request"
        ).items():
            with self.subTest(key=key), self.assertRaises(ValueError):
                verify({**ENV, key: value}, RELEASE, GRADLE, DATA)

    def test_release_and_bytes(self):
        for change in (
            dict(prerelease=False),
            dict(draft=True),
            dict(tag_name="v1.5.0"),
            dict(assets=[]),
            dict(assets=RELEASE["assets"] * 2)
        ):
            with self.assertRaises(ValueError):
                verify(ENV, RELEASE | change, GRADLE, DATA)

        with self.assertRaises(ValueError):
            verify(ENV, RELEASE, GRADLE, b"changed")

        for value in ("120", "1.5.0", "formulus"):
            with self.assertRaises(ValueError):
                verify(ENV, RELEASE, GRADLE.replace(value, "other"), DATA)

    def simulate(
        self,
        mode="draft",
        old="108",
        status="completed",
        digest=HASH,
        error=None
    ):
        self.api = Mock(side_effect=[
            {"id": "42"},
            {"tracks": [
                {"track": "beta", "releases": [
                    {"status": status, "versionCodes": [old]}
                ]}
            ]},
            {"versionCode": 120, "sha256": digest},
            {"track": "beta", "releases": [
                {"versionCodes": ["120"], "status": mode}
            ]},
            {},
            error
        ])

        submit(self.api, TAG, "120", mode, DATA, HASH)

    def test_beta_only(self):
        for mode in ["draft", "completed"]:
            self.simulate(mode)
            calls = self.api.call_args_list

            self.assertTrue(
                calls[3].args[1].endswith("/tracks/beta")
            )

            self.assertEqual(
                calls[3].args[2]["releases"][0]["status"],
                mode
            )

            self.assertTrue(
                calls[4].args[1].endswith(":validate")
            )

            self.assertTrue(
                calls[5].args[1].endswith(
                    ":commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW"
                )
            )

    def test_abort(self):
        for change in [
            dict(old="120"),
            dict(status="draft"),
            dict(digest="bad")
        ]:
            with self.assertRaises(ValueError):
                self.simulate(**change)

            self.assertEqual(
                self.api.call_args.args[0],
                "DELETE"
            )

    def test_no_retry_on_unknown_commit(self):
        with self.assertRaises(TimeoutError):
            self.simulate(error=TimeoutError())

        self.assertEqual(self.api.call_count, 6)
