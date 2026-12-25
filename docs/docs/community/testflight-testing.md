---
title: Testing with TestFlight
description: Install and verify approved Formulus and ODE Desktop beta builds.
---

# Testing with TestFlight

TestFlight lets contributors evaluate approved Apple beta builds
before production distribution. This guide covers Formulus on iOS
and ODE Desktop on macOS.

Availability depends on publisher approval, build processing,
device compatibility and the status of each testing group.

## Before you begin

You need:

- An iPhone or Mac supported by the intended beta build.
- An Apple Account and the TestFlight app.
- An approved invitation for the application you intend to test.
- Access to an isolated Synkronus test project.
- Synthetic records and attachments supplied for the exercise.

Check the minimum operating system version in the approved build
invitation. Ask the testing coordinator if compatibility is unclear.

Community testers do not need an App Store Connect role to join
an approved external testing group.

Never use production credentials or research data in beta testing.

## Formulus on iPhone

The Formulus publisher must confirm the signed device distribution
route before this testing path can be considered available.

1. Install [TestFlight](https://apps.apple.com/app/testflight/id899247664)
   on your iPhone.
2. Request the approved Formulus invitation from the testing coordinator.
3. Open the invitation and accept it using your Apple Account.
4. Check the application name, version and build number.
5. Install the intended build and launch Formulus.
6. Record the iOS version, device model and installed build number.
7. Use the assigned sample server for the first synchronization.

Do not substitute an unsigned simulator build for a signed iPhone
build. If access is unavailable, record the blocker and request
an updated invitation or approved alternative.

## ODE Desktop on Mac

1. Install TestFlight on your Mac.
2. Request the separate approved ODE Desktop invitation.
3. Accept the invitation and select the intended Desktop build.
4. Check the version, build number and device compatibility.
5. Install and launch ODE Desktop.
6. Record the macOS version, processor architecture and build number.
7. Create a disposable test workspace and use the assigned sample server.

Do not point the beta application at an existing production workspace.
Preserve any previous test workspace until pending work is accounted for.

Publisher instructions are maintained in the
[Desktop TestFlight guide](https://github.com/OpenDataEnsemble/ode/blob/dev/desktop/docs/TESTFLIGHT.md).

## First synchronization

Use the resettable test environment tracked in
[issue #1155](https://github.com/OpenDataEnsemble/ode/issues/1155).
Ask the environment maintainer for the approved setup instructions,
sample bundle, assigned project and reset procedure.

Do not begin synchronization until the environment is ready and
the intended server has been confirmed.

### Prepare the test run

Record the following before opening either application:

- Test run identifier and assigned project.
- Approved Formulus and Desktop build numbers.
- Device models and operating system versions.
- Synkronus version and sample bundle version.
- Expected starting observation identifiers and totals.
- Expected attachment sizes and original file checksums.
- Known limitations for the selected build pair.

Use the same assigned project for the paired iPhone and Mac
exercise. Other testers must have separate projects or stacks.

Use an empty starting state for new-record exercises and the
approved seeded state for existing-record exercises. Do not
load the same fixture twice.

Request credentials privately. Do not include passwords, tokens,
private server addresses or sign-in QR codes in reports.

### Formulus acceptance checks

1. Launch the intended TestFlight build.
2. Confirm the application version and build number.
3. Configure the assigned server and sign in with the test account.
4. Synchronize and verify that the expected sample forms are available.
5. Disconnect from the network.
6. Open a sample form and save a synthetic observation as a draft.
7. Close and reopen Formulus.
8. Verify that the draft and its entered values are preserved.
9. Complete the observation and include a synthetic attachment.
10. Reconnect to the network and synchronize.
11. Confirm that synchronization completes without an unresolved error.
12. Verify the observation and attachment against the expected server state.

Record the observation identifier for the Desktop verification.
Use a unique synthetic marker to locate the record if its
identifier is not exposed in the application interface.

Do not delete the application or clear local storage to recover
from a failed synchronization while unsynchronized work remains.

### ODE Desktop acceptance checks

1. Launch the intended macOS TestFlight build.
2. Confirm the application version and build number.
3. Create a dedicated profile and select a disposable workspace.
4. Configure the same assigned sample server.
5. Sign in using the authorized test account.
6. Synchronize and locate the observation created on the iPhone.
7. Compare its identifier, form values and attachment.
8. Quit and reopen Desktop.
9. Verify that the workspace and synchronized records remain accessible.
10. Disconnect from the network and confirm local records remain readable.
11. Reconnect and repeat synchronization.
12. Confirm that the repeated synchronization does not duplicate records.

When Workbench is included in the approved build, verify that the
trusted sample bundle can be downloaded and its expected forms
opened. Do not enable scripts from an untrusted bundle.

TestFlight builds may differ from direct macOS downloads.
Consult the
[Desktop privacy policy](../legal/ode-desktop-privacy-policy.md)
and the approved build limitations.

### Verify the paired result

| Check | Expected result |
|---|---|
| Installation | Both intended builds launch on physical devices. |
| Authentication | Both applications access the assigned project. |
| Offline draft | Formulus preserves entered values after reopening. |
| First sync | Both applications complete synchronization. |
| Observation identity | The same synthetic record is available on both clients. |
| Attachment integrity | Expected original bytes and checksums are preserved. |
| Repeat sync | No duplicate observation is introduced. |
| Workspace persistence | Desktop retains access after reopening. |
| Project isolation | Other test projects remain unchanged. |

Ask the environment maintainer to verify server-side identifiers,
record totals and original attachment checksums when these are
not exposed by the client interface.

An attachment preview or successful download alone does not prove
that the original bytes were preserved.

Mark every check as passed, failed, blocked or not tested.
A successful installation without a successful first sync is
not sufficient for paired-build acceptance.

### Finish and reset

Confirm that pending work has synchronized before requesting
a reset. Preserve evidence needed to investigate any failure.

Use only the approved reset procedure for the assigned test run.
Never reset a shared or production server.

Ask the environment maintainer to confirm that the reset restored
the expected starting state without affecting other projects.

## Distribution states

| State | Meaning |
|---|---|
| Build validation | Packaging or signing checks; not tester availability. |
| Internal testing | Eligible App Store Connect users in an approved internal group. |
| External review pending | The intended external build is not yet approved for distribution. |
| External testing | Eligible build available through an approved external group. |
| Production | Separate App Store review and release process. |

A successful upload does not establish external availability.
A successful TestFlight installation does not establish production
availability.

## When access is unavailable

Contact the testing coordinator with the application, intended build,
device operating system and observed availability status.

If external review is pending, record the next access check date.
Use the previous approved working beta where it remains available
and compatible.

Stable alternatives are described in the
[Formulus installation guide](../getting-started/installation/installing-formulus.md)
and the
[ODE Desktop installation guide](../getting-started/installation/installing-ode-desktop.md).

Testing a stable alternative does not satisfy candidate-build
acceptance checks.

Only the authorized group owner may approve invitation distribution
or tester notifications. Do not publish private invitations, access
credentials or unapproved public links.
