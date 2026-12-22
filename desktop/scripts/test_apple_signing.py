"""Test the signing job with synthetic certificates and no Apple credentials."""
import hashlib
import os
import ssl
import subprocess
import unittest
from unittest.mock import patch

from apple_signing import select, verify_package


TEAM = "A123456789"


def issue(name, team=TEAM):
    pem = subprocess.check_output([
        "openssl", "req", "-new", "-x509", "-newkey", "ec",
        "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", os.devnull,
        "-subj", f"/OU={team}/CN={name}", "-days", "1",
    ], stderr=subprocess.PIPE)
    der = ssl.PEM_cert_to_DER_cert(pem.decode("ascii"))
    return pem, hashlib.sha1(der).hexdigest().upper(), hashlib.sha256(der).hexdigest()


class SigningTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = issue("Apple Distribution: Example")
        cls.legacy = issue(f"3rd Party Mac Developer Application: Example ({TEAM})")
        cls.installer = issue(f"3rd Party Mac Developer Installer: {TEAM}")
        cls.other = issue(f"Mac Installer Distribution: Example ({TEAM})", "B123456789")
        cls.direct = issue(f"Developer ID Installer: Example ({TEAM})")

    def resolve(self, *certs, invalid=()):
        # Exercise actual OpenSSL parsing. Only the macOS security tool is simulated.
        check_output = subprocess.check_output

        def command(args, **kwargs):
            if args[0] != "security":
                return check_output(args, **kwargs)
            if args[1] == "find-certificate":
                self.assertEqual(args[2:], ["-a", "-p", "test.keychain"])
                return b"".join(cert[0] for cert in certs)
            self.assertEqual(args[:4], ["security", "find-identity", "-v", "-p"])
            self.assertEqual(args[-1], "test.keychain")
            self.assertIn(args[4], ("codesigning", "basic"))
            return "".join(
                f'  {i}) {cert[1].lower()} "Display label without team"\n'
                for i, cert in enumerate(certs, 1)
                if cert not in invalid and
                (args[4] == "basic" or cert in (self.app, self.legacy))
            ).encode()

        with patch("subprocess.check_output", side_effect=command):
            return select("test.keychain", TEAM)

    def test_team_from_certificate_and_policy_from_keychain(self):
        for app in (self.app, self.legacy):
            self.assertEqual(self.resolve(app, self.installer, self.other, self.direct),
                             (app[1], self.installer[1], self.installer[2]))

    def test_reject_wrong_team_type_invalid_or_ambiguous(self):
        with self.assertRaisesRegex(ValueError, "installer certificate matches STORE_TEAM_ID"):
            self.resolve(self.app, self.other)
        with self.assertRaisesRegex(ValueError, "No Mac App Store installer certificate"):
            self.resolve(self.app, self.direct)
        with self.assertRaisesRegex(ValueError, "No valid application identity"):
            self.resolve(self.app, self.installer, invalid=(self.app,))
        with self.assertRaisesRegex(ValueError, "No valid installer identity"):
            self.resolve(self.app, self.installer, invalid=(self.installer,))
        with self.assertRaisesRegex(ValueError, "Multiple valid application"):
            self.resolve(self.app, self.legacy, self.installer)

    def test_package_must_use_selected_leaf(self):
        def entry(number, cert):
            digest = bytes.fromhex(cert[2]).hex(" ").upper()
            return (f"   {number}. Example\n       SHA256 Fingerprint:\n"
                    f"           {digest[:65]}\n           {digest[66:]}\n").encode()

        report = entry(1, self.installer) + entry(2, self.other)
        verify_package(report, self.installer[2])
        with self.assertRaisesRegex(ValueError, "Package signer"):
            verify_package(report, self.other[2])
        with self.assertRaisesRegex(ValueError, "Package signer"):
            verify_package(b"", self.installer[2])
