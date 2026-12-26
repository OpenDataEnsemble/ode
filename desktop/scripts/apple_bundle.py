"""Stage and verify the exact sandbox app crossing the signing job boundary."""
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import plistlib
import re
import stat
import subprocess
import sys

from apple_version import BUNDLE

APP = Path("ODE Desktop.app/Contents")
SANDBOX = Path("src-tauri/Entitlements.sandbox.plist")


def require(ok, message):
    if not ok:
        raise ValueError(message)


def entitlements(profile, team, fingerprint):
    require(re.fullmatch("[A-Z0-9]{10}", team), "Invalid team")
    require(team in profile["TeamIdentifier"], "Wrong team")
    require(profile["ExpirationDate"].replace(tzinfo=timezone.utc) > datetime.now(timezone.utc),
            "Expired profile")
    require("ProvisionedDevices" not in profile and not profile.get("ProvisionsAllDevices"),
            "Expected a Mac App Store Connect profile")
    require("OSX" in profile["Platform"] or "macOS" in profile["Platform"], "Wrong platform")
    require(fingerprint.upper() in {
        hashlib.sha1(cert).hexdigest().upper() for cert in profile["DeveloperCertificates"]
    }, "Signing identity is not authorized by this profile")
    allowed = profile["Entitlements"]
    require(not any(allowed.get(k) for k in ("get-task-allow", "com.apple.security.get-task-allow")),
            "Debug profile")
    app_id = allowed["com.apple.application-identifier"]
    require(app_id in {prefix + "." + BUNDLE for prefix in profile["ApplicationIdentifierPrefix"]},
            "Expected explicit Desktop App ID")
    require(allowed["com.apple.developer.team-identifier"] == team, "Wrong team entitlement")
    result = plistlib.loads(SANDBOX.read_bytes())
    result["com.apple.application-identifier"] = app_id
    result["com.apple.developer.team-identifier"] = team
    if allowed.get("beta-reports-active") is True:
        result["beta-reports-active"] = True
    return result


def check_permissions(app):
    # The runner owns the bundle. Check the installed mode bits, since a
    # successful read by the runner says nothing about other Mac users.
    for path in (app, *app.rglob("*")):
        mode = path.lstat().st_mode
        require(stat.S_ISREG(mode) or stat.S_ISDIR(mode), f"Unexpected bundle entry: {path}")
        executable = stat.S_ISDIR(mode) or path.parent == app / "Contents/MacOS"
        required = 0o555 if executable else 0o444
        require(mode & required == required,
                f"Insufficient bundle permissions {stat.S_IMODE(mode):04o} on {path}")


def inspect(stage):
    record = json.loads(Path("build-record.json").read_text())
    info = APP / "Info.plist"
    require(not any(p.is_symlink() for p in APP.parent.rglob("*")), "Unexpected app symlink")
    props = plistlib.loads(info.read_bytes())
    require(props["CFBundleIdentifier"] == BUNDLE, "Wrong bundle identifier")
    require(props["CFBundleShortVersionString"] == record["version"], "Wrong version")
    binaries = list((APP / "MacOS").iterdir())
    require(len(binaries) == 1 and binaries[0].is_file() and binaries[0].name != "ode" and
            props["CFBundleExecutable"] == binaries[0].name, "Unexpected executable or CLI")
    executable = binaries[0]
    subprocess.run(["lipo", executable, "-verify_arch", "arm64", "x86_64"], check=True)
    fields = dict(CFBundleVersion=record["build"], ODEGitCommit=record["commit"],
                  ODEWorkflowRun=record["run_id"], ODEStoreBuild=True,
                  LSApplicationCategoryType="public.app-category.productivity")
    if stage:
        props.update(fields)
        info.write_bytes(plistlib.dumps(props))
    else:
        require(all(props.get(k) == v for k, v in fields.items()), "Build record mismatch")


if __name__ == "__main__":
    if sys.argv[1:] == ["stage"]:
        inspect(True)
    elif sys.argv[1:] == ["check"]:
        inspect(False)
    elif len(sys.argv) == 3 and sys.argv[1] == "check-permissions":
        check_permissions(Path(sys.argv[2]))
    elif sys.argv[1] == "profile":
        _, _, profile_path, team, identity, output = sys.argv
        profile = plistlib.loads(Path(profile_path).read_bytes())
        Path(output).write_bytes(plistlib.dumps(entitlements(profile, team, identity)))
    else:
        raise SystemExit("Expected stage, check, check-permissions or profile")
