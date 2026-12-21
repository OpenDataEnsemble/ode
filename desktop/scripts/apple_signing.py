"""Select valid App Store identities without relying on Keychain display names."""
from dataclasses import dataclass
import hashlib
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


def valid_identities(keychain, policy):
    listing = subprocess.check_output(
        ["security", "find-identity", "-v", "-p", policy, keychain]
    )
    return {value.decode().upper() for value in
            re.findall(rb"(?m)^[ \t]*\d+\)\s+([0-9a-fA-F]{40})\s", listing)}


def certificate(pem):
    # Separate fields on lines and escape control characters in their values.
    output = subprocess.check_output(
        ["openssl", "x509", "-noout", "-subject", "-nameopt", "sep_multiline,esc_ctrl,sname"],
        input=pem,
    )
    names = re.findall(rb"(?m)^[ \t]*CN[ \t]*=[ \t]*([^\r\n]+)", output)
    units = re.findall(rb"(?m)^[ \t]*OU[ \t]*=[ \t]*([^\r\n]+)", output)
    kind = names[0].partition(b":")[0] if len(names) == 1 else b""
    team = units[0] if len(units) == 1 else b""
    der = ssl.PEM_cert_to_DER_cert(pem.decode("ascii"))
    # security and codesign use SHA-1 as the keychain identity reference.
    return Certificate(hashlib.sha1(der).hexdigest().upper(), kind, team, der)


def select(keychain, team):
    certificates = subprocess.check_output(["security", "find-certificate", "-a", "-p", keychain])
    blocks = re.findall(rb"-----BEGIN CERTIFICATE-----.*?-----END CERTIFICATE-----", certificates, re.S)
    candidates = {certificate(pem + b"\n") for pem in blocks}

    def choose(role, policy, types):
        typed = [cert for cert in candidates if cert.kind in types]
        if not typed:
            raise ValueError(f"No Mac App Store {role} certificate found. Check the exported .p12 type.")
        owned = [cert for cert in typed if cert.team == team.encode("ascii")]
        if not owned:
            raise ValueError(f"No {role} certificate matches STORE_TEAM_ID.")
        valid = valid_identities(keychain, policy)
        matches = [cert for cert in owned if cert.reference in valid]
        if not matches:
            raise ValueError(f"No valid {role} identity. Check expiry, trust chain and private key.")
        if len(matches) != 1:
            raise ValueError(f"Multiple valid {role} identities. Export only the intended identity.")
        return matches[0]

    app = choose("application", "codesigning",
                 {b"Apple Distribution", b"3rd Party Mac Developer Application"})
    installer = choose("installer", "basic",
                       {b"3rd Party Mac Developer Installer", b"Mac Installer Distribution"})
    return app.reference, installer.reference, hashlib.sha256(installer.der).hexdigest()


def verify_package(report, expected):
    # pkgutil lists the signing leaf first, followed by intermediate and root certificates.
    leaf = re.split(rb"(?m)^[ \t]*2\.", report, maxsplit=1)[0]
    match = re.search(rb"SHA256 Fingerprint:\s*((?:[0-9a-fA-F]{2}\s*){32})", leaf)
    if not match or b"".join(match[1].split()).decode().lower() != expected:
        raise ValueError("Package signer does not match the selected installer certificate.")


if __name__ == "__main__":
    try:
        if len(sys.argv) == 4 and sys.argv[1] == "select":
            print(*select(sys.argv[2], sys.argv[3]))
        elif len(sys.argv) == 3 and sys.argv[1] == "verify-package":
            verify_package(sys.stdin.buffer.read(), sys.argv[2])
        else:
            raise SystemExit("Expected select or verify-package")
    except ValueError as error:
        raise SystemExit(str(error)) from None
