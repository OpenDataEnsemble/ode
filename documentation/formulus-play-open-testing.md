# Formulus Google Play open testing

## Before preparing the track

Ask the publisher to confirm open-testing eligibility, countries, account
eligibility, upload and app-signing certificates, and the highest assigned
Play code across all tracks and uploads. Include the highest published or
reserved F-Droid code. Use the [four-code allocation rules](../formulus/android/ANDROID_RELEASE.md).
Use only the AAB published with an approved prerelease and record its tag,
resolved commit, package identity, version name and code, verified signing
identity, and SHA-256.

The local checker compares a review record against GitHub prerelease metadata
and checks the downloaded bytes using the shared release-asset verifier. It
does not read the AAB manifest, check certificate trust or grant approval.
Obtain those facts independently using publisher-approved tooling.

From the repository root:

```bash
python3 scripts/check-formulus-play-candidate.py \
  release.json candidate-evidence.json FULL_TAG_COMMIT artifacts
python3 scripts/test-check-formulus-play-candidate.py
```

Pass the full commit resolved independently from the official tag. The
evidence JSON needs `tag`, `commit`, `package_id`, `version_name`,
`version_code`, `highest_play_code`, `highest_fdroid_code`,
`publisher_approval`, `signing_verification` and `track_eligibility`.
The last three fields reference reviewed evidence. Keep internal links or
signing information private. Place `app-release.aab` in the artifact directory.

## Publisher handoff and acceptance

1. With publisher agreement, prepare a draft in **Test and release → Testing →
   Open testing**. Verify package, approved AAB digest, candidate range and
   eligible locations. Keep production settings unchanged.
2. Agree with the Apple testing round on dates, build identifiers, fixture,
   feedback channel and pause owner. Ask the publisher to record the actual Play
   opt-in link and verify availability before testers use it.
3. On one physical Android device outside the publisher team, join through the
   link and confirm the exact build. Save a synthetic draft with an attachment
   offline, install the next eligible test build, resume and sync. Verify one
   copy of the observation and its original attachment.
4. On another device that did not opt in, verify it still receives stable.
   Record both outcomes and pause further test releases through the publisher
   if access, integrity or version selection differs from expectations.
5. When leaving testing, confirm pending data has synced and server receipt is
   verified. Leaving stops test eligibility. A lower-code stable build will
   not automatically replace the test build. Wait for an eligible higher-code
   stable build and escalate any need for a manual recovery before uninstalling.

See [Google Play testing and version selection](https://support.google.com/googleplay/android-developer/answer/9845334).
