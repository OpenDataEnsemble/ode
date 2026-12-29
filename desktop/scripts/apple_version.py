"""Prepare an ephemeral Desktop checkout for the Mac App Store workflow."""
import json
import os
from pathlib import Path
import re
import subprocess

BUNDLE = "org.opendataensemble.custodian"
CANDIDATE = re.compile(r"refs/tags/v([0-9]+\.[0-9]+\.[0-9]+)-(?:alpha|beta|rc)\.[1-9][0-9]*")


def semver(value):
    if not re.fullmatch(r"(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}", value, re.ASCII):
        raise ValueError("Expected a numeric major.minor.patch version")
    return tuple(map(int, value.split(".")))


def version_for(ref, source, beta):
    # A stable tag can never silently inherit the testing override.
    if ref == "refs/tags/v" + source:
        semver(source)
        return source
    if ref != "refs/heads/dev":
        raise ValueError("Choose dev or a stable vX.Y.Z tag matching Desktop")
    return beta if semver(beta) > semver(source) else source


def check_source(root, env):
    """Keep stable tags on main and explicit testing candidates on dev."""
    ref, sha = env["GITHUB_REF"], env["GITHUB_SHA"]

    def resolve(name):
        return subprocess.check_output(["git", "rev-parse", "--verify", name],
                                       cwd=root, text=True).strip()

    if resolve("HEAD") != sha:
        raise ValueError("Wrong source checkout")
    candidate = CANDIDATE.fullmatch(ref)
    if candidate and env["GITHUB_EVENT_NAME"] != "release":
        raise ValueError("A prerelease requires a published release event")
    if env["GITHUB_EVENT_NAME"] == "release":
        event = json.loads(Path(env["GITHUB_EVENT_PATH"]).read_text())
        release = event["release"]
        if (event["action"] != "published" or release["draft"] or release["prerelease"] != bool(candidate)
                or ref != "refs/tags/" + release["tag_name"] or env["GITHUB_RUN_ATTEMPT"] != "1"):
            raise ValueError("Expected the first run of a published release matching its tag")
        if candidate and (env.get("GITHUB_REF_PROTECTED") != "true"
                          or env.get("GITHUB_REPOSITORY") != "OpenDataEnsemble/ode"
                          or env.get("ODE_TESTFLIGHT_CANDIDATE") != release["tag_name"] + "@" + sha):
            raise ValueError("Expected the approved protected testing tag and commit")
    if ref.startswith("refs/tags/"):
        if not ref.startswith("refs/tags/v"):
            raise ValueError("Expected a vX.Y.Z tag")
        semver(candidate[1] if candidate else ref[len("refs/tags/v"):])
        if resolve(ref + "^{commit}") != sha:
            raise ValueError("Tag no longer points to the release commit")
        branch = "dev" if candidate else "main"
        if subprocess.run(["git", "merge-base", "--is-ancestor", sha,
                           "refs/remotes/origin/" + branch], cwd=root).returncode != 0:
            raise ValueError("Desktop release tag must point to a commit on " + branch)
    return sha


def build_number(run, offset):
    # One shared sequence across marketing versions. Each new dispatch gets a
    # unique run number. Old workflow attempts must never upload again.
    if run < 1 or offset < 0 or run + offset > 9999:
        raise ValueError("Apple build sequence out of range")
    return str(run + offset)


def prepare(root, ref, commit, run, offset):
    if not re.fullmatch("[0-9a-f]{40}", commit):
        raise ValueError("Invalid Git commit")
    config = root / "src-tauri/tauri.conf.json"
    settings = json.loads(config.read_text())
    if settings["identifier"] != BUNDLE:
        raise ValueError("Unexpected bundle ID")
    source = settings["version"]
    candidate = CANDIDATE.fullmatch(ref)
    # Apple accepts the numeric marketing version. Preserve the full tag in the record.
    version_ref = "refs/tags/v" + candidate[1] if candidate else ref
    version = version_for(version_ref, source, (root / "testflight-version.txt").read_text().strip())
    build = build_number(run, offset)
    edits = {}
    # Keep the About screen, native crate and Synkronus client header aligned.
    for name, prefix in [
        ("package.json", '  "version": "'),
        ("src-tauri/tauri.conf.json", '  "version": "'),
        ("src-tauri/Cargo.toml", '[package]\nname = "odedesktop"\nversion = "'),
        ("src-tauri/Cargo.lock", '[[package]]\nname = "odedesktop"\nversion = "'),
        ("src/lib/synkConstants.ts", "export const SYNKRONUS_CLIENT_VERSION = '"),
    ]:
        path = root / name
        content = path.read_text()
        token = prefix + source + prefix[-1]
        if content.count(token) != 1:
            raise ValueError("Desktop version mismatch in " + name)
        edits[path] = content.replace(token, prefix + version + prefix[-1])
    for path, content in edits.items():
        path.write_text(content)
    return dict(version=version, build=build, commit=commit, ref=ref, bundle=BUNDLE,
                source_version=source, run_number=run, offset=offset)


if __name__ == "__main__":
    env = os.environ
    sha = check_source(Path.cwd(), env)
    ref = env["GITHUB_REF"]
    if env["GITHUB_EVENT_NAME"] == "pull_request":
        ref = "refs/heads/dev"  # exercise the beta path on the synthetic merge commit
    record = prepare(Path.cwd(), ref, sha, int(env["GITHUB_RUN_NUMBER"]),
                     int(env.get("BUILD_OFFSET") or 0))
    record.update(ref=env["GITHUB_REF"], run_id=env["GITHUB_RUN_ID"],
                  attempt=env["GITHUB_RUN_ATTEMPT"])
    Path("build-record.json").write_text(json.dumps(record, indent=2) + "\n")
    label = "{version} ({build}) from {commit}".format(**record)
    print(label)
    with open(env["GITHUB_STEP_SUMMARY"], "a") as summary:
        print("ODE Desktop " + label, file=summary)
