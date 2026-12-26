---
title: Test Formulus and ODE Desktop with TestFlight
---

# Join a shared testing round

You can help with an iPhone, a Mac or both. You do not need an Apple developer account.
Each testing round uses one release candidate, one sample project and one set of tasks.

## Find the current invitation

For v1.5.0, open the [testing record](https://github.com/OpenDataEnsemble/ode/issues/1147).
Look for the latest round marked **Open**. It lists the start and end in UTC,
the supported devices and operating systems, the sample project and two invitations.

| Device | Invitation to use | Check before you start |
| --- | --- | --- |
| iPhone | Formulus for iOS | Match the Formulus version and build in TestFlight. |
| Mac | ODE Desktop for macOS | Match the Desktop version and build in TestFlight. |

If the round is pending, a link is missing or your device cannot join, leave a
comment on the testing record with the platform and error message. Do not post
your Apple ID. You can also help review the test instructions while you wait.

## Install and test

1. Install [TestFlight](https://testflight.apple.com/) on the device. Open the
   invitation for that device, accept and install the specified build. Check
   the number in parentheses. The two apps have different build numbers.
2. Use a test device and the sample Synkronus server. A beta can replace an
   existing installation. If the device holds field data or unsent drafts,
   stop and use another device. Never uninstall a working app to join a round.
3. On iPhone, open the sample form offline. Enter the assigned sample code,
   attach a test photo and save a draft. Close Formulus, reopen it, resume
   the draft and check both the code and photo. Submit and sync when online.
4. On Mac, sync the sample project. Find the same observation by its code,
   verify the photo and edit the agreed field. Sync again. Have the iPhone
   tester confirm that the change arrived once and the photo still opens.
5. If you only have one device, record the sample code so another tester can
   finish the other half. If the build changes during the round, pause until
   the coordinator confirms the replacement and which steps to repeat.

Report the app, version, build, device, OS, sample code and result on the
testing record. For a failure, include the steps, expected result and actual
result in the linked feedback issue. Use TestFlight for private crash reports.
Remove personal details, server addresses, credentials and real project data
from screenshots. Stop testing and notify the coordinator if a draft disappears,
a record is duplicated or data crosses profiles.

## Open a round as a coordinator

Keep the public invitation links separate for each app. Have the group owner
approve both links. Use a separate review group or hold distribution while
Apple reviews each build. Do not give the public group early access to one
platform while the other is waiting.

1. Match both workflow summaries to the same tag and full commit. Verify each
   build internally first. Record external beta review separately for each app.
2. After both builds clear review, have the publisher make the pair available
   to the two external groups. Verify both invitations with testers outside
   the publishing team. Confirm that the selected build numbers are available.
3. Post one opening notice on the testing record. Use the table below. Keep
   one active round at a time. Apple processing times can differ, so set the
   start after both checks. Never post private access codes.
4. At the end, record results and outstanding bugs. Mark the round closed.
   A replacement needs a new round or a clearly dated revision. Record which
   earlier results are still valid. Production release remains a separate decision.

| Round details | Include |
| --- | --- |
| Status | Pending, Open, Paused or Closed |
| Source and dates | Tag, full commit, start and end in UTC |
| Formulus | Version, build, iOS requirements, approved public link and run |
| ODE Desktop | Version, build, macOS requirements, approved public link and run |
| Shared tasks | Sample server instructions, fixture revision, task list and result link |
| Support | Coordinator, backup, feedback route and next check date |

Check access and build expiry weekly. Plan replacements 30 days before expiry
and escalate at 14 days if either platform still lacks a replacement.
