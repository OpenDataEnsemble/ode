# Check a Formulus build number

Fetch the trusted OpenDataEnsemble remote before running this from the repository root.
The check executes the release scripts on both remote branches in temporary folders.
It leaves the checkout, tags and release workflows alone.

```sh
git fetch upstream main dev
node --test scripts/release/check-formulus-codes.test.mjs
node scripts/release/check-formulus-codes.mjs
```

Use `--remote origin` only in a clone of the upstream repository. Ask the publishers
for the highest code used or committed to another binary on each channel. Include
all Play tracks and drafts, App Store Connect uploads still processing, the highest
F-Droid ABI code and signed GitHub APKs. Include any outstanding reservations for
other builds. Never treat an unknown value as zero.

For example, *if* both publishers confirm the following numbers, run

```sh
node scripts/release/check-formulus-codes.mjs --play 108 --apple 108 --fdroid 111 --github 108
```

The example proposes 112 through 115. If Apple already received 112, the proposal
moves to 116 through 119. A source reservation for the upcoming binary is a floor,
not proof of availability. Record the two commit IDs, channel maxima, UTC check
time, proposed range and publisher confirmations in #1141. Do not include credentials.

Before tagging, align both branches on the approved base through reviewed PRs.
For each lower branch run `node scripts/bumpNativeBuildCode.js --increment N`
from `formulus` with N equal to the difference, then `node scripts/validateNativeVersions.js`.
Leave marketing versions to their own change. Do not bump a branch already on the agreed base.

Each new alpha, beta, release candidate or rebuilt binary consumes a fresh block.
After publishing, review the next-code PR against its target branch and carry the
same reservation to the other branch before tagging again. Recheck the stores
first, especially after an interrupted upload. The dry run shows what each
branch would do independently, so its two results can differ.
