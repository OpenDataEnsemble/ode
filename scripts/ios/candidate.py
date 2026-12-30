"""Check the reviewed source before the workflow can enter a signing environment."""
import json
import os
from pathlib import Path
import re
import subprocess


def check(root, env):
    sha = env["GITHUB_SHA"]
    ref = env["GITHUB_REF"]
    if (env["GITHUB_REPOSITORY"] != "OpenDataEnsemble/ode"
            or env["GITHUB_REF_PROTECTED"] != "true" or env["GITHUB_RUN_ATTEMPT"] != "1"
            or not re.fullmatch("[0-9a-f]{40}", sha)):
        raise ValueError("Use a protected ref in the upstream repository, first attempt only")

    def resolve(name):
        return subprocess.check_output(["git", "rev-parse", "--verify", name],
                                       cwd=root, text=True).strip()

    if resolve("HEAD") != sha:
        raise ValueError("Unexpected checkout")
    version = json.loads((root / "formulus/package.json").read_text())["version"]
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version):
        raise ValueError("Expected a numeric Formulus version")
    branch = "dev"
    if env["GITHUB_EVENT_NAME"] == "release":
        event = json.loads(Path(env["GITHUB_EVENT_PATH"]).read_text())
        release = event["release"]
        tag = release["tag_name"]
        if tag == "v" + version:
            branch = "main"
        if release["prerelease"] is not (branch == "dev"):
            raise ValueError("Wrong release type")
        if (event["action"] != "published" or release["draft"] is not False
                or ref != "refs/tags/" + tag
                or branch == "dev" and not re.fullmatch("v" + re.escape(version) + r"-(alpha|beta|rc)\.[1-9][0-9]*", tag)
                or env.get("ODE_TESTFLIGHT_CANDIDATE") != tag + "@" + sha
                or resolve(ref + "^{commit}") != sha):
            raise ValueError("Expected the approved published release and matching version")
    elif env["GITHUB_EVENT_NAME"] != "workflow_dispatch" or ref != "refs/heads/dev":
        raise ValueError("Manual signing requires protected dev")
    subprocess.run(["git", "merge-base", "--is-ancestor", sha, "refs/remotes/origin/" + branch],
                   cwd=root, check=True)
    project = (root / "formulus/ios/Formulus.xcodeproj/project.pbxproj").read_text()
    builds = re.findall(r"CURRENT_PROJECT_VERSION = (\d+);", project)
    approved = env.get("FORMULUS_APPROVED_BUILD", "")
    if (not re.fullmatch("[1-9][0-9]*", approved) or int(approved) % 4
            or int(approved) + 3 > 2_100_000_000 or builds != [approved, approved]):
        raise ValueError("Confirm both publishers' reserved build number in #1141")
    return version, approved


if __name__ == "__main__":
    version, build = check(Path.cwd(), os.environ)
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        print(f"version={version}\nbuild={build}", file=output)
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        print(f"Formulus {version} ({build}) from {os.environ['GITHUB_SHA']}", file=summary)
