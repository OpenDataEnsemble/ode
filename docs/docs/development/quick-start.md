---
sidebar_position: 5
---

# Run ODE end to end on your machine

In this tutorial you start a local Synkronus server, connect Formulus to it, publish a form and collect your first observation. It takes about 15 minutes.

## Overview

This guide walks you through setting up a complete ODE environment and creating your first form.

## Before you start

- Install Git and make sure Docker is running with Docker Compose available. These are needed for the local Synkronus server in Step 1.
- Choose a test device or simulator and have credentials for a test account on your Synkronus server ready before connecting Formulus.
- Choose how to install Formulus. On Android, you can install the prebuilt APK without setting up a source build. To build from source, follow [Development Setup](./setup.md) for your platform. The iOS source build and iOS Simulator require macOS and Xcode.

## Step 1: Start Synkronus Server

Using Docker Compose is the fastest method:

```bash
# Clone the repository
git clone https://github.com/OpenDataEnsemble/ode.git
cd ode/synkronus

# Start the server with Docker Compose
docker compose up -d
```

The server will be available at `http://localhost:8080`.

## Step 2: Install Formulus App

For either source build below, start in `ode/synkronus`, where Step 1 leaves you.

<Tabs>
  <TabItem value="android" label="Android">

Download and install the APK from the [releases page](https://github.com/OpenDataEnsemble/ode/releases), or build from source:

```bash
cd ../packages/tokens && pnpm install && pnpm run build
cd ../../formulus
pnpm install
pnpm run android
```

  </TabItem>
  <TabItem value="ios" label="iOS">

Build from source (requires macOS and Xcode):

```bash
cd ../packages/tokens && pnpm install && pnpm run build
cd ../../formulus
pnpm install
cd ios && bundle install && bundle exec pod install && cd ..
pnpm run ios
```

  </TabItem>
</Tabs>

## Step 3: Configure the App

1. Open the Formulus app
2. Navigate to Settings
3. Enter the server URL. If Synkronus is running on your development computer, use the address for your device:

   | Device | Server URL |
   | --- | --- |
   | Android Emulator | `http://10.0.2.2:8080` |
   | iOS Simulator | `http://localhost:8080` |
   | Physical phone | `http://192.168.1.100:8080` (replace the IP with your development computer's local network address and connect the phone to the same network) |
4. Enter your credentials (create a user account first if needed)
5. Save the configuration

## Step 4: Create Your First Form

Forms are defined using JSON schema. Create a simple form:

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "title": "Name"
    },
    "age": {
      "type": "integer",
      "title": "Age",
      "minimum": 0,
      "maximum": 120
    }
  },
  "required": ["name", "age"]
}
```

Use the schema above and follow [Your First Form](/docs/using/your-first-form) to package it in an app bundle, publish it to Synkronus, and install it in Formulus.

## Step 5: Collect Data

1. Open the Formulus app
2. Navigate to your form
3. Enter a unique test label in **Name**, such as `Quick Start test 2026-12-20-01`, and enter `42` in **Age**. Change the label for each test and use made-up values instead of personal information.
4. Submit the form to save the observation on your device.
5. Open the **Sync** tab. Under **Pending items**, the **Observations** count shows how many local records are waiting to upload.
6. Tap **Sync observations (pull+push)** and wait for sync to finish. Uploading requires a read-write or admin account. A read-only account can download updates.

A successful sync status is for the whole sync. Use Step 6 to check whether your specific test observation reached Synkronus.

## Step 6: Verify Data Collection

1. In your computer's browser, open the Portal for the same Synkronus server you configured in Formulus. If the server is running on your computer as shown in Step 1, open `http://localhost:8080`.
2. Sign in with an admin account for that server. The Portal shows **Data Export** only to admins.
3. Open **Data Export**. In **Observations (raw JSON)**, select **Export raw JSON** to download a ZIP archive.
4. Open or extract the ZIP and find the folder for the form type you submitted. Open the JSON files in that folder and look for one with your unique test label in `data.name` and the value `42` in `data.age`.

Finding the matching record in the export confirms that your test observation reached Synkronus.

Use an isolated test instance and keep the ZIP private, since it may contain other observations from the server.

## Next Steps

Now that you have a working setup:

- Learn about [form design](/guides/form-design) to create more complex forms
- Explore [custom applications](/guides/custom-applications) for specialized workflows
- Review the [API reference](/docs/reference/rest-api/overview) for integration options
- Read about [synchronization](/using/synchronization) to understand data flow

## Troubleshooting

### Server Not Accessible

If the mobile app cannot connect to the server:

<Tabs>
  <TabItem value="physical" label="Physical Device">

Verify the server is running: `curl http://localhost:8080/health`

Check firewall settings

Use your development computer's local network address, for example `http://192.168.1.100:8080`.

Ensure device and server are on the same network

  </TabItem>
  <TabItem value="emulator" label="Android Emulator">

Use `10.0.2.2` instead of `localhost`: `http://10.0.2.2:8080`

Verify the server is running on the host machine

Check that port 8080 is accessible

  </TabItem>
  <TabItem value="simulator" label="iOS Simulator">

Use `http://localhost:8080` when Synkronus is running on the Mac that hosts the simulator.

Verify the server is running

Check firewall settings

  </TabItem>
</Tabs>

### Forms Not Appearing

If forms don't appear in the app:

- Verify the form was uploaded correctly
- Check that the app has synchronized with the server
- Review server logs for errors

### Synchronization Issues

If **Pending items** on the **Sync** tab still shows an **Observations** count after syncing, some local records are still waiting to upload:

1. Check that the active Formulus profile is the one you used to collect the observation and that its server URL is correct.
2. Check that the server is running and reachable from your device. For a local server, follow [Server Not Accessible](#server-not-accessible) for your device type.
3. Check that the profile uses a read-write or admin account. A read-only account can pull updates, but it cannot upload the observation.
4. Once the connection or account issue is resolved, tap **Sync observations (pull+push)** again. If sync fails again, note the error shown in Formulus and check the Synkronus server logs.

### Test Observation Missing from the Export

If sync finished but you cannot find your test record:

1. Confirm that the Portal is connected to the same Synkronus server as Formulus. Sign in as an admin for that server if **Data Export** is missing.
2. Download a new ZIP after synchronization finishes. In the folder for the form you submitted, look for your exact dummy label in `data.name` and `42` in `data.age`.
3. If the export fails, note the error shown in the Portal and check the Synkronus server logs. If you need to ask for help, share the error message with any sensitive details removed and keep the archive and credentials private.

## Related Documentation

- [Installation Guide](/docs/getting-started/installation)
- [Your First Form](/using/your-first-form)
- [Form Design Guide](/guides/form-design)

