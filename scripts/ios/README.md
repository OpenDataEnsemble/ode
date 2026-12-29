# Formulus on TestFlight

The existing simulator check still runs on pull requests. Changes to this workflow
also build an unsigned device archive without publisher secrets. The signed path
uses the existing Formulus app, never submits to the App Store and never creates
certificates, profiles or app records.

## Before enabling signing

1. Ask the current Apple publisher to confirm the existing app record, team,
   bundle identifier, manual upload process and highest build, including pending
   uploads. If another job already uploads this version, leave this one disabled.
   Confirm the encryption declaration and testing details with the publisher.
2. Finish the build allocation in #1141 with both publishers. Align the Android
   base and both iOS configurations in a separate reviewed change. Set the
   repository variable `FORMULUS_APPROVED_BUILD` to that exact base only when
   it is reserved for this binary. Clear it once Apple receives the upload.
3. Protect `dev` and the release tags. Configure both environments below with
   required publisher reviews, prevent self-review, and allow only protected
   `dev` and reviewed version tags. Verify those restrictions before storing
   any secret. Use environment secrets, never repository-wide credentials.
4. Compare the resolved Podfile.lock with the simulator job for this revision.
   The checked-in lockfile predates the MapLibre integration. Review changes
   before approving a signed run. Check the recorded hash again before upload.

| Environment | Configuration |
| --- | --- |
| `formulus-testflight` | Set variables `IOS_BUNDLE_ID` and `STORE_TEAM_ID` from the existing record. Set secrets `IOS_P12`, `IOS_P12_PASSWORD` and `IOS_PROFILE` for its Apple Distribution identity and App Store profile. Encode the two files as base64. |
| `formulus-testflight-upload` | Require a second decision after Apple validation. This job needs no certificate or profile. |
| Both | Use an authorized team API key with `STORE_KEY_ID`, `STORE_ISSUER_ID` and base64 `STORE_API_KEY`. Give both environments the same independent `IOS_HANDOFF_KEY`, 32 random bytes encoded as base64, for the one-day encrypted artifact. Never use signing material as the handoff key. |

Leave the Desktop environment and its credentials unchanged. Confirm the account
owner approves this access. Never put a profile, password or key in an issue.

## Rehearse first

Run **Formulus TestFlight** on protected `dev` in **validate** mode. Check the
commit and build in the summary before approving. The job signs in a temporary
keychain on a hosted Mac, checks the exported app and validates it with Apple.
It stops without an upload. Review warnings about privacy, symbols and compliance.
The simulator is still a separate test.

For an approved internal upload, choose **upload** on the same reviewed revision.
This produces a new archive, validates it and requests a separate upload approval.
Check the commit, resolved Pods, version, build and IPA digest before granting
that approval. The second job restores and checks that exact IPA without rebuilding.

## Coordinate a prerelease

Before publishing an alpha, beta or release candidate from `dev`, confirm both
apps have the numeric version in the tag. Set the repository variable
`ODE_TESTFLIGHT_CANDIDATE` to the exact tag, an `@` and the full commit SHA.
For example, use the tag `v1.5.0-rc.1` with the SHA from `git rev-parse HEAD`.
Check the same commit is approved for Desktop. The prerelease runs the same two
approvals. Stable releases require a protected vX.Y.Z tag on main, the same exact tag@SHA approval, and a fresh approved build. Tag pushes alone do not trigger uploads.
Publishing a prerelease also starts the existing Android release process.

Check App Store Connect for processing and compliance before announcing a build.
If the upload times out, check Apple's build list first. Do not rerun a job that
may have uploaded successfully. Use a new allocation and tag for a replacement.
Remove the candidate variable after both uploads. On a real iPhone, confirm
internal access, sign into the shared test server, resume an offline draft and
sync a sample attachment. Record the build, commit, digest, redacted run link and
result in #1142. Track external review and the shared testing window separately
in #1143 and #1147. Keep public group access off until the pair is ready.
