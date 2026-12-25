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
