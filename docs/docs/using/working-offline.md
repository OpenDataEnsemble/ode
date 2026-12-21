---
sidebar_position: 6
---

# Working Offline

Formulus can collect and save observations on your phone while you are offline. Use this checklist on the phone you will take into the field, before you leave reliable coverage.

## Before departure

### While you are online

- [ ] Open **Menu** and check the **Active profile** name. Tap it to open **Profiles** if you need to select the project profile. Confirm the **Server URL** in that profile’s connection settings with your project lead, then sign in while you have coverage. Check that **Menu** shows the expected account. If you will upload observations, the account needs **Read-write** or **Admin** access.

- [ ] Open **Sync** and find **App bundle**. If **Update** is available, tap it and wait for it to finish. Check that **Local** and **Server** show the same version and that it is the version your project expects. If the app asks you to sync pending work first, check that the sync succeeds before relying on the update.
- [ ] In **Forms** or your project’s custom app, open each form you will need. Check that it is the expected form and that you can start a new observation.

- [ ] Check free space in the phone’s storage settings. Leave room for the planned observations and any photos or recordings. Check the battery level, charge the phone, and pack a compatible cable and power bank or arrange charging in the field.
- [ ] **If your forms use attachments or location**, try the relevant controls on this phone. For example, take a fictional test photo or try a location capture while you can still resolve permission prompts. Grant only the permissions your project needs.

### With the phone offline

- [ ] Turn off Wi-Fi and mobile data. Open the form you will use in the field and confirm it loads from the phone.

- [ ] **If you have a profile connected to a project-approved, isolated test server**, fill out the intended form offline with fictional values and a unique test label. Submit it and check for the save confirmation. If the form needs a photo or a location, verify the required control works offline using a safe test subject or a project-approved test location.

Submitting saves the observation on the phone. A saved observation can still be waiting to upload. Arrange a test with your project lead if you need to confirm offline saving and have no approved test setup.

## When you reconnect

1. Return to a reliable connection and confirm the same project profile is active. In **Sync**, look under **Pending items** for the **Observations** count. This is the total waiting to upload. The section may also show pending **Attachments**.
2. If items are pending, tap **Sync observations (pull+push)** and wait for it to finish. Check the result and look again for **Pending items**. Check attachments separately if your project collects them.
3. To confirm receipt of a specific test observation, ask a Synkronus Portal admin to export observations from the same test server after syncing and look for your unique test label. The app’s sync result and pending count describe the sync and its queue. The matching exported record confirms receipt of that observation. Follow [Quick Start’s Portal verification steps](../development/quick-start.md#step-6-verify-data-collection) for the raw JSON export, using your own fictional label and form type. Keep the downloaded ZIP private because it may contain other observations.

## If a check fails

- **A form is missing or unavailable offline.** Reconnect and recheck the active profile, bundle versions, and form list. If the form still fails, tell your project lead the form name, bundle version, and error before leaving coverage.
- **Work stays pending after reconnecting.** Keep the observations on the phone. Confirm the connection, project server, and upload access, then retry from **Sync** on a stable connection. If items are still pending, tell your project lead the pending counts and the error message. Keep credentials and observation contents private.

See [connection checks for a failed sync](./synchronization.md#sync-failed-error) and [Troubleshooting](./troubleshooting.md#quick-fixes-for-data-collectors) for help with connection and form errors.
