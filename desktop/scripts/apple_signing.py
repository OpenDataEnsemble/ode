"""Select valid App Store identities without relying on Keychain display names."""
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import plistlib
import re
import ssl
import subprocess
import sys


@dataclass(frozen=True)
class Certificate:
    reference: str
    kind: bytes
    team: bytes
    der: bytes
    common_name: str


def valid_identities(keychain, policy):
    listing = subprocess.check_output(
        ["security", "find-identity", "-v", "-p", policy, keychain]
    )
    return {value.decode().upper() for value in
            re.findall(rb"(?m)^[ \t]*\d+\)\s+([0-9a-fA-F]{40})\s", listing)}


def certificate(pem):
    # Read X.509 fields directly. A rendered subject can combine attributes
    # on a single line, escape characters, or vary with the OpenSSL version.
    fields = json.loads(subprocess.check_output(
        ["ruby", "--disable-gems", "-ropenssl", "-rjson", "-e",
         "puts JSON.generate(OpenSSL::X509::Certificate.new(STDIN.read).subject.to_a)"],
        input=pem, stderr=subprocess.DEVNULL,
    ))
    names = [value for key, value, _ in fields if key == "CN"]
    units = [value for key, value, _ in fields if key == "OU"]
    kind = names[0].partition(":")[0].encode() if len(names) == 1 else b""
    team = units[0].encode() if len(units) == 1 else b""
    der = ssl.PEM_cert_to_DER_cert(pem.decode("ascii"))
    # security and codesign use SHA-1 as the keychain identity reference.
    return Certificate(hashlib.sha1(der).hexdigest().upper(), kind, team, der, names[0] if len(names) == 1 else "")


def profile_certificates(profile, team):
    if profile.get("TeamIdentifier") != [team]:
        raise ValueError("Provisioning profile TeamIdentifier disagrees with STORE_TEAM_ID.")
    if profile.get("Entitlements", {}).get("com.apple.developer.team-identifier") != team:
        raise ValueError("Provisioning profile team entitlement disagrees with STORE_TEAM_ID.")
    allowed = profile.get("DeveloperCertificates", [])
    if not allowed or not all(isinstance(der, bytes) and der for der in allowed):
        raise ValueError("Provisioning profile has no usable application certificates.")
    return set(allowed)


def select(keychain, team, profile):
    authorized = profile_certificates(profile, team)
    print("Profile team and team entitlement match STORE_TEAM_ID.", file=sys.stderr)
    certificates = subprocess.check_output(["security", "find-certificate", "-a", "-p", keychain])
    blocks = re.findall(rb"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----", certificates, re.S)
    candidates = {certificate(pem + b"\n") for pem in blocks}

    def choose(role, policy, types):
        typed = [cert for cert in candidates if cert.kind in types]
        if not typed:
            raise ValueError(f"No Mac App Store {role} certificate found. Check the exported .p12 type.")
        if role == "application":
            typed = [cert for cert in typed if cert.der in authorized]
            if not typed:
                raise ValueError("No imported application certificate is authorized by this profile.")
            print("Profile authorizes an imported application certificate.", file=sys.stderr)
        if not any(re.fullmatch(rb"[A-Z0-9]{10}", cert.team) for cert in typed):
            raise ValueError(f"No {role} certificate has a single usable Team ID (OU).")
        owned = [cert for cert in typed if cert.team == team.encode("ascii")]
        if not owned:
            raise ValueError(f"No {role} certificate matches STORE_TEAM_ID.")
        valid = valid_identities(keychain, policy)
        matches = [cert for cert in owned if cert.reference in valid]
        if not matches:
            raise ValueError(f"No valid {role} identity. Check expiry, trust chain and private key.")
        if len(matches) != 1:
            raise ValueError(f"Multiple valid {role} identities. Export only the intended identity.")
        print(f"Verified {role} certificate, team and valid Keychain identity.", file=sys.stderr)
        return matches[0]

    app = choose("application", "codesigning",
                 {b"Apple Distribution", b"3rd Party Mac Developer Application"})
    installer = choose("installer", "basic",
                       {b"3rd Party Mac Developer Installer", b"Mac Installer Distribution"})
    # productbuild documents --sign as the exact certificate common name.
    # Keep the SHA-256 check independent of the name used to locate the key.
    if not installer.common_name.isprintable() or installer.common_name.strip() != installer.common_name:
        raise ValueError("Invalid installer common name.")
    return app.reference, hashlib.sha256(installer.der).hexdigest(), installer.common_name


def verify_entitlements(app, expected):
    # The default display format is for humans. Request a plist explicitly.
    signed = subprocess.check_output(["codesign", "-d", "--entitlements", "-", "--xml", app])
    try:
        actual = plistlib.loads(signed)
    except plistlib.InvalidFileException:
        raise ValueError("Could not read signed entitlements as a plist.") from None
    if actual != expected:
        raise ValueError("Signed entitlements differ from approved set.")


def verify_package(report, expected):
    # pkgutil lists the signing leaf first, followed by intermediate and root certificates.
    leaf = re.split(rb"(?m)^[ \t]*2\.", report, maxsplit=1)[0]
    match = re.search(rb"SHA256 Fingerprint:\s*((?:[0-9a-fA-F]{2}\s*){32})", leaf)
    if not match or b"".join(match[1].split()).decode().lower() != expected:
        raise ValueError("Package signer does not match the selected installer certificate.")


if __name__ == "__main__":
    try:
        if len(sys.argv) == 5 and sys.argv[1] == "select":
            profile = plistlib.loads(Path(sys.argv[4]).read_bytes())
            print(*select(sys.argv[2], sys.argv[3], profile))
        elif len(sys.argv) == 4 and sys.argv[1] == "verify-entitlements":
            verify_entitlements(sys.argv[2], plistlib.loads(Path(sys.argv[3]).read_bytes()))
        elif len(sys.argv) == 3 and sys.argv[1] == "verify-package":
            verify_package(sys.stdin.buffer.read(), sys.argv[2])
        else:
            raise SystemExit("Expected select, verify-entitlements or verify-package")
    except ValueError as error:
        raise SystemExit(str(error)) from None
