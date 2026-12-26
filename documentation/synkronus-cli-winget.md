# Prepare Synkronus CLI manifests locally

The generated manifests describe the published standalone Windows CLI binaries
as portable executables. The architecture mapping is WinGet x64 to GitHub
amd64, and WinGet arm64 to GitHub arm64. The command alias is `synk`.

From the repository root, select a stable tag and an illustrative package ID.
The ID below is a proposal. Confirm ownership and the publication destination
with maintainers before using an identifier in a shared source.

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
Windows assets into a separate directory and run
[`verify-release-assets.py`](../scripts/verify-release-assets.py) with the same
release JSON, tag and both exact filenames.

On Windows, run `winget validate winget-manifests`. On each architecture,
exercise installation, the `synk` alias, upgrade and removal in a disposable
environment. See [Microsoft's manifest and validation guidance](https://learn.microsoft.com/en-us/windows/package-manager/package/winget-validation).
Generation does not publish anything. The [manual CLI installation](../synkronus-cli/README.md)
remains available while ownership and native validation are pending.
