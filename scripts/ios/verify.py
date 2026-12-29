"""Inspect a device archive and the exported App Store package before validation."""
import os
from pathlib import Path
import plistlib
import subprocess
import sys


def inspect(app, version, build, bundle):
    info = plistlib.loads((app / "Info.plist").read_bytes())
    expected = {"CFBundleIdentifier": bundle, "CFBundleShortVersionString": version,
                "CFBundleVersion": build, "DTPlatformName": "iphoneos"}
    for key, value in expected.items():
        if info.get(key) != value:
            raise ValueError("Unexpected " + key)
    for name in ["Camera", "LocationWhenInUse", "Microphone", "PhotoLibrary"]:
        if not info.get("NS" + name + "UsageDescription", "").strip():
            raise ValueError("Missing purpose string for " + name)
    for name in ["main.jsbundle", "formplayer_dist/index.html"]:
        if not (app / name).stat().st_size:
            raise ValueError("Empty resource " + name)
    manifest = plistlib.loads((app / "PrivacyInfo.xcprivacy").read_bytes())
    if not manifest.get("NSPrivacyAccessedAPITypes"):
        raise ValueError("Check privacy manifest")
    return app / info["CFBundleExecutable"]


def uuids(binary):
    output = subprocess.check_output(["xcrun", "dwarfdump", "--uuid", binary], text=True)
    return {line.split()[1] for line in output.splitlines() if "(arm64)" in line}


if __name__ == "__main__":
    app = Path(sys.argv[1])
    binary = inspect(app, os.environ["VERSION"], os.environ["BUILD"], os.environ["IOS_BUNDLE_ID"])
    symbols = Path(sys.argv[2]) / "Formulus.app.dSYM"
    ids = uuids(binary)
    if not ids or ids != uuids(symbols):
        raise ValueError("The device executable and arm64 debug symbols must match")
    if (app / "embedded.mobileprovision").exists():
        subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
