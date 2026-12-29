
"""Publish approved Formulus bundles to Google Play open testing."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import urllib.error
import urllib.request

HOST = "https://androidpublisher.googleapis.com"
BASE = "/androidpublisher/v3/applications/org.opendataensemble.formulus/edits"
TRACK = "beta"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def verify(env, release, gradle, bundle):
    tag = env["GITHUB_REF_NAME"]
    sha = env["GITHUB_SHA"]

    match = re.fullmatch(
        r"v([0-9]+[.][0-9]+[.][0-9]+)-(alpha|beta|rc)[.][1-9][0-9]*",
        tag
    )

    require(
        match and re.fullmatch("[0-9a-f]{40}", sha)
        and env["GITHUB_REPOSITORY"] == "OpenDataEnsemble/ode"
        and env["GITHUB_EVENT_NAME"] == "release"
        and env["GITHUB_RUN_ATTEMPT"] == "1"
        and env["GITHUB_REF_PROTECTED"] == "true"
        and env["GITHUB_REF"] == "refs/tags/" + tag
        and env["PLAY_CANDIDATE"] == tag + "@" + sha
        and release["tag_name"] == tag
        and release["prerelease"] is True
        and release["draft"] is False,
        "Unapproved prerelease"
    )

    code = env["PLAY_BUILD"]

    require(
        re.fullmatch("[1-9][0-9]{0,9}", code)
        and int(code) % 4 == 0
        and int(code) + 3 <= 2100000000,
        "Invalid allocation"
    )

    for field, value in (
        ("applicationId", '"org.opendataensemble.formulus"'),
        ("versionCode", code),
        ("versionName", '"' + match[1] + '"')
    ):
        require(
            re.findall(
                r"^\s*" + field + r"\s*=\s*(\S+)",
                gradle,
                re.M
            ) == [value],
            field
        )

    require(
        env["PLAY_MODE"] in ("draft", "completed"),
        "Invalid open testing mode"
    )

    digest = hashlib.sha256(bundle).hexdigest()
    assets = [
        a for a in release["assets"]
        if a["name"].endswith(".aab")
    ]

    require(
        len(assets) == 1
        and assets[0]["name"] == "app-release.aab"
        and assets[0]["digest"] == "sha256:" + digest,
        "Release AAB mismatch"
    )

    return digest


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(method, path, payload=None):
    binary = isinstance(payload, bytes)

    body = (
        payload if binary or payload is None
        else json.dumps(payload).encode()
    )

    request = urllib.request.Request(
        HOST + path,
        data=body,
        method=method,
        headers={
            "Authorization": "Bearer " + os.environ["PLAY_ACCESS_TOKEN"],
            "Content-Type": (
                "application/octet-stream"
                if binary else "application/json"
            )
        }
    )

    try:
        with urllib.request.build_opener(
            NoRedirect
        ).open(request, timeout=300) as response:
            return json.loads(response.read() or b"{}")

    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"Play API {method} {path} failed ({exc.code}). "
            "Check Play Console before retrying."
        ) from None


def submit(call, tag, code, mode, bundle, digest):
    require(mode in ("draft", "completed"), "Invalid mode")

    edit = call("POST", BASE, {})["id"]

    require(
        re.fullmatch("[a-zA-Z0-9_-]+", edit),
        "Unexpected edit ID"
    )

    root = BASE + "/" + edit
    track = root + "/tracks/" + TRACK
    committing = False

    try:
        tracks = call("GET", root + "/tracks")["tracks"]

        require(
            any(t["track"] == TRACK for t in tracks),
            "Confirm existing open testing track"
        )

        for t in tracks:
            for r in t.get("releases", []):
                if t["track"] == TRACK:
                    require(
                        r["status"] == "completed",
                        "Review existing unfinished open test"
                    )

                require(
                    all(
                        int(c) < int(code)
                        for c in r.get("versionCodes", [])
                    ),
                    "Code already reached"
                )

        uploaded = call(
            "POST",
            "/upload" + root + "/bundles?uploadType=media",
            bundle
        )

        require(
            str(uploaded["versionCode"]) == code
            and uploaded["sha256"].lower() == digest,
            "Play returned a different bundle"
        )

        release = {
            "name": "Formulus " + tag,
            "versionCodes": [code],
            "status": mode
        }

        result = call(
            "PUT",
            track,
            {"track": TRACK, "releases": [release]}
        )

        require(
            result["track"] == TRACK
            and any(
                r["versionCodes"] == [code]
                and r["status"] == mode
                for r in result["releases"]
            ),
            "Unexpected Play response"
        )

        call("POST", root + ":validate")

        committing = True

        call(
            "POST",
            root + ":commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW"
        )

    finally:
        if not committing:
            call("DELETE", root)


if __name__ == "__main__":
    require(
        sys.argv[1:] in (["check"], ["submit"]),
        "Expected check or submit"
    )

    files = list(Path("play-input").rglob("*.aab"))

    require(
        len(files) == 1 and files[0].name == "app-release.aab",
        "Expected one release AAB"
    )

    data = files[0].read_bytes()
    env = os.environ

    digest = verify(
        env,
        json.loads(
            (Path(env["RUNNER_TEMP"]) / "play-release.json").read_text()
        ),
        Path("formulus/android/app/build.gradle").read_text(),
        data
    )

    print(
        "Formulus",
        env["GITHUB_REF_NAME"],
        env["PLAY_BUILD"],
        digest,
        "beta",
        env["PLAY_MODE"]
    )

    if sys.argv[1] == "submit":
        submit(
            api,
            env["GITHUB_REF_NAME"],
            env["PLAY_BUILD"],
            env["PLAY_MODE"],
            data,
            digest
        )

        print("Play edit committed. Check publishing status in Play Console.")
