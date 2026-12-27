# Prepare Synkronus CLI manifests locally

The generated manifests describe the published standalone Windows CLI binaries
as portable executables. The architecture mapping is WinGet x64 to GitHub
amd64, and WinGet arm64 to GitHub arm64. The command alias is `synk`.

From the repository root, select a stable tag and an illustrative package ID.
The ID below is a proposal. Confirm ownership and the publication destination
with maintainers before using an identifier in a shared source.

Install the manifest generator dependency in a Python virtual environment:

```bash
python3 -m venv .venv-winget
source .venv-winget/bin/activate
python3 -m pip install -r scripts/requirements-winget.txt
```

```bash
tag=v1.4.0
gh api "repos/OpenDataEnsemble/ode/releases/tags/$tag" > release.json
python3 scripts/generate-synkronus-winget.py release.json winget-manifests \
  --package-id OpenDataEnsemble.SynkronusCLI
python3 scripts/test-generate-synkronus-winget.py
```

The output directory must be new. Generation rejects drafts, prereleases,
duplicate or missing assets, unexpected URLs, and missing or malformed
published SHA-256 digests. To check the actual binary bytes, download both
Windows assets (`synkronus-cli-windows-[arch].exe`) into a separate directory and run
[`verify-release-assets.py`](../scripts/verify-release-assets.py) with the same
release JSON, tag and both exact filenames.

The generated manifests use schema version `1.28.0`, as recommended by
the [WinGet community repository PR template](https://github.com/microsoft/winget-pkgs/blob/master/.github/PULL_REQUEST_TEMPLATE.md).

On Windows, run `winget validate --manifest winget-manifests`. On each architecture,
exercise installation, the `synk` alias, upgrade and removal in a disposable
environment. See [Microsoft's manifest and validation guidance](https://learn.microsoft.com/en-us/windows/package-manager/package/winget-validation).
Generation does not publish anything. The [manual CLI installation](../synkronus-cli/README.md)
remains available while ownership and native validation are pending.

## Continuous integration

The `Synkronus CLI (WinGet)` job in the main CI workflow runs the
manifest regression tests when the generator, its tests, or its Python
dependency file changes. The shared `general` change filter also triggers
the job when the CI workflow changes. Manual CI runs execute these tests.

The CI Summary reports the WinGet job result and fails when that
job fails or is cancelled.

These tests parse and compare all three generated YAML manifests using
synthetic release metadata. After dependency installation, the tests do
not require network access or a Windows runner. Native WinGet validation and
installation testing remain separate acceptance requirements.

## Publication follow-up

Actual package publication is a separate step under
[issue #518](https://github.com/OpenDataEnsemble/ode/issues/518).

Before submitting manifests to a shared WinGet source:

- Confirm the package identifier and publisher ownership.
- Agree on the public or private publication destination.
- Verify stable release assets and their SHA-256 digests.
- Complete native Windows validation for x64 and arm64.
- Agree on the release automation and maintenance responsibilities.

Automatic publication is not enabled by this workflow.
