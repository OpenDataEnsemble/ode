# Reporting problems with Formulus and ODE Desktop

Use the [beta report form](https://github.com/OpenDataEnsemble/ode/issues/new?template=beta.yml) for a reproducible problem with sample data. The form becomes available once it reaches the default branch. Until then, copy the questions below into a new bug report. Use the same link in the tester guide and candidate build list.

- Which app, version, build number and installation channel did you use?
- Which device model, operating system and test server version did you use?
- Were you connected? How often did it happen? Which build last worked?
- What did you do, what did you expect and what happened instead?
- Could offline work be at risk?

Keep the app installed if a draft or upload may be missing. Do not clear storage, sign out, reinstall or repeatedly sync to see if that helps. Contact the test coordinator privately. Replace names with sample labels, omit locations and remove account details, server addresses, sign-in codes and private files. Use TestFlight for private Apple crash feedback. For other sensitive material, request a private channel from the coordinator before sharing. Follow the [security policy](../SECURITY.md) for vulnerabilities.

## Reviewing reports

Before inviting testers, record the reviewer, backup and next review date in #1153. The backup covers absences. Check both TestFlight apps for feedback and crashes and review open beta reports each week. During the freeze, check daily. Escalate possible data loss, unauthorized access and repeatable crashes to #1153 immediately using only a redacted description.

1. Match the app, channel and build to the commit in #1147. Ask for the missing build number if the match is ambiguous. Link duplicates to one issue. Keep any private crash reference in the restricted review notes.
2. Record severity, impact, owner, next review date and reproduction steps. Block release for unresolved critical or high severity regressions. If the issue may affect real users, test on a separate synthetic project.
3. Link the fix and the exact replacement build. Ask the reporter or a second tester to repeat the steps. Record the result, date and evidence before closing. Reopen if the problem persists.

## Example walkthroughs

These are fictional practice runs. Replace the example identifiers with real build entries and links when testing.

| Report | Build lookup and action | Retest |
| --- | --- | --- |
| Formulus on iPhone lost the pending indicator for Site 01 after reconnecting twice | Match iOS 1.5.0 (201) to its source in the build list. Escalate possible loss immediately. Link the queue fix and keep the original installation intact. | On iOS 1.5.0 (202), repeat offline save, restart and retry twice. Verify one ID, matching original and empty queue. |
| ODE Desktop on Mac quit every time a sample draft opened | Match macOS 1.5.0 (51) to the crash entry and source. Escalate the repeated crash. Link the draft fix without publishing the crash log. | On macOS 1.5.0 (52), reopen the same sample three times, verify its values and check for new crashes. |

Record each actual result with the report number, affected commit, owner, fix PR, replacement build, evidence and next review date. An example is never a passing release result.
