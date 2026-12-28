# Packaged Desktop and CLI release acceptance

Use this runbook with the exact builds agreed for [the release candidate](https://github.com/OpenDataEnsemble/ode/issues/1147). A stable-release rehearsal can test these steps while candidate builds are pending. Label it with its actual version and repeat the checks with the approved candidate.

## Verify downloads

For GitHub release files, capture the metadata for the exact release tag. Run these commands from the repository root after replacing the tag and filenames with the approved values.

```bash
tag=v1.4.0
mkdir -p artifacts
gh api "repos/OpenDataEnsemble/ode/releases/tags/$tag" > release.json
gh release download "$tag" --repo OpenDataEnsemble/ode --dir artifacts \
  --pattern 'ode-desktop-linux-amd64-*' --pattern 'synkronus-cli-linux-amd64'
python3 scripts/verify-release-assets.py release.json "$tag" artifacts \
  ode-desktop-linux-amd64-ODE.Desktop_1.4.0_amd64.deb \
  ode-desktop-linux-amd64-ODE.Desktop_1.4.0_amd64.AppImage \
  ode-desktop-linux-amd64-ODE.Desktop-1.4.0-1.x86_64.rpm \
  synkronus-cli-linux-amd64
```

The verifier requires Python 3.11 or newer. It checks the tag, exact asset name, size and published SHA-256. A missing published digest leaves the file unverified even when a local hash can be calculated. Inspect platform signing and identity separately. For Store and TestFlight builds, record the channel, application identity, build number and approved source mapping. Record when the channel provides no downloadable file or hash.

On Linux, inspect a Debian package with `dpkg-deb -f FILE.deb Package Version Architecture` and an RPM with `rpm -qp --queryformat '%{NAME} %{VERSION}-%{RELEASE} %{ARCH}\n' FILE.rpm`. Use a throwaway apt or RPM test host for installation acceptance. On a development host, `dpkg-deb -x FILE.deb DIRECTORY` and `FILE.AppImage --appimage-extract` support isolated inspection. Record extraction and normal installed startup separately.

## Exercise the packaged tools

Use a standard OS account and synthetic data in a private workspace. Use the same sample app revision and observation manifest as the [end-to-end field test](https://github.com/OpenDataEnsemble/ode/issues/1157). If that fixture is unavailable, record the substitute and its commit. Include Likert, duration and linked sub-observation fields.

1. Start packaged Desktop. Confirm the expected application version and open a dedicated test workspace. Restart and check that it reopens. On sandboxed macOS, deny the workspace grant once, then reopen and grant it. Record both outcomes.
2. In Workbench, open the sample app and preview its form and custom app. Validate the bundle, import synthetic observation JSON, edit one observation and confirm the edit persists after restart.
3. Export Parquet. Open it in a supported analysis tool and assert that observation IDs, row counts, edited values and attachment references match the fixture. Compare with the field test using the same run and record identifiers.
4. Use the published Synkronus CLI with a separate config file for each role. Run version, login and user listing. Validate and deploy the bundle as an administrator. Exercise push, pull and export. Confirm a restricted user receives the expected denial for administrator-only actions. Compare exported records with the same fixture. Use a disposable server owned by the tester or a dedicated [release test environment](https://github.com/OpenDataEnsemble/ode/issues/1155).
5. Record evidence for each check. Never copy credentials, tokens, sign-in QR codes, personal profiles or signing material into the report.

See the packaging guides for [Microsoft Store](../desktop/docs/WINDOWS_STORE.md), [TestFlight](../desktop/docs/TESTFLIGHT.md) and [direct macOS downloads](../desktop/docs/MACOS_DISTRIBUTION.md). Preserve signing and provisioning settings during testing.

## Record coverage

Use a separate row for each architecture and delivery channel. Record pass, fail, blocked or untested for each individual check. Source tests, metadata inspection, extracted startup and installed runtime exercise provide different levels of coverage.

| Platform and channel | Artifact, digest or channel build ID | OS version and architecture | Checks and outcome | Redacted evidence |
| --- | --- | --- | --- | --- |
| Windows Store x64 | | | | |
| Windows Store ARM64 | | | | |
| macOS TestFlight Intel | | | | |
| macOS TestFlight Apple silicon | | | | |
| macOS direct Intel | | | | |
| macOS direct Apple silicon | | | | |
| Linux AMD64 Debian | | | | |
| Linux AMD64 AppImage | | | | |
| Linux AMD64 RPM | | | | |

Add rows for each published CLI architecture and for any other supported Linux package that was tested. Link results to [issue #1150](https://github.com/OpenDataEnsemble/ode/issues/1150), with the owner or dependency for each blocked check.
