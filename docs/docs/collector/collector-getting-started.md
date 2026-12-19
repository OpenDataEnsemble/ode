---
sidebar_position: 1
title: Getting Started with Formulus
---

# Getting Started: Data Collection with Formulus

This guide walks you through installing Formulus and submitting your first form. It should take about **10-15 minutes**.

## What You'll Need

Before starting, make sure you have:

- ✅ A smartphone (Android 8.0+ or iOS 13.0+)
- ✅ Internet access (for downloading and initial setup)
- ✅ Instructions from your project manager (server URL, project code, or app link)

## Step 1: Install Formulus

### Option A: F-Droid (Android)

1. Open the [Formulus page on F-Droid](https://f-droid.org/en/packages/org.opendataensemble.formulus/)
2. Install the F-Droid client if prompted
3. Tap **Install** and wait for the download to complete

### Option B: App Store (iPhone and iPad)

1. Open the [Formulus App Store page](https://apps.apple.com/dk/app/formulus/id6798318215)
2. Tap **Get**
3. Authenticate with Face ID, Touch ID, or Apple ID
4. Wait for installation to complete

### Option C: Obtainium or direct APK (Android)

Use [Obtainium](https://github.com/ImranR98/Obtainium) with `https://github.com/OpenDataEnsemble/ode` for updates from GitHub Releases, or download the APK directly from [Downloads](/downloads).

:::note
The [Downloads](/downloads) page has the current Android APK and all desktop/CLI downloads.
:::

## Step 2: Open Formulus & Connect to Your Project

1. **Open Formulus** - Tap the app icon on your home screen
2. **See the welcome screen** - You'll see the Formulus logo and connection options
3. **Enter Server Details** - Ask your project manager for:
   - Server URL (e.g., `https://forms.myorganization.org`)
   - Project Code or QR code
4. **Authenticate** - Enter credentials provided by your project manager
5. **Download Forms** - Formulus will download available forms for your project

:::tip Getting Your Server Details
Your project manager should provide you with:
- The server web address
- Your username and password (or a QR code)
- The project or team you're assigned to

If you don't have these, contact your project manager.
:::

## Step 3: Submit Your First Form

### Opening a Form

1. **Tap the "+" button** or **"New Submission"** in the app
2. **Select a form** from the list
3. **Read the form title** - This tells you what you're collecting

### Filling Out the Form

Forms contain different types of fields:

| Type | How to Fill | Example |
|------|-----------|---------|
| **Text** | Type your answer | Name, comments |
| **Number** | Enter digits | Age, count |
| **Date** | Tap to pick a date | Birthday, visit date |
| **Multiple Choice** | Select one option | Gender, yes/no |
| **Photo** | Tap camera icon | Pictures of situation |
| **GPS** | Tap location button | Geographic coordinates |

:::info Required Fields
Fields marked with a **red asterisk (*)** must be filled out before submitting.
:::

### Example: Simple Survey

Let's say you're filling out a health survey:

```
Question: What is your name?
↓ Type: "John Smith"

Question: What is your age?
↓ Tap number field and type: "32"

Question: Are you feeling healthy today?
↓ Select: "Yes" or "No"

Question: Date of visit
↓ Tap calendar icon and select today's date
```

### Validating Your Answers

**As you type**, Formulus checks if your answers are valid:

- ✅ **Green checkmark** = Answer is correct
- ❌ **Red error** = Something is wrong (e.g., age over 150)
- ⚠️ **Yellow warning** = Be careful with this answer

Fix any errors before submitting.

## Step 4: Submit the Form

### When You're Done

1. **Review your answers** - Scroll up to check everything
2. **Look for the Submit button** - Usually at the bottom
3. **Tap Submit** - Formulus will validate your form
4. **Confirm** - You'll see a message saying the form was submitted

### What Happens After Submit?

```
Submitted Locally
    ↓
Form saved on your phone
    ↓
Waiting to sync with server
    ↓
[When you connect to internet]
    ↓
Synced to Server ✅
```

You'll see a **"Submitted"** section in the app showing all your completed forms.

## Step 5: Sync Your Data

Syncing sends your completed forms from your phone to the server.

### Automatic Sync

When your phone has internet:
- Formulus automatically syncs in the background
- You'll see a sync icon (🔄) at the top of the app
- Submissions appear as "Synced"

### Manual Sync

To sync manually:

1. **Tap the sync icon** (usually at top-right of app)
2. **Wait for the sync to complete**
3. **Check the status** - Green checkmark means success

:::tip Sync Status
- 🟢 **Synced** - Successfully sent to server
- 🟡 **Pending** - Waiting to sync
- 🔄 **Syncing** - Currently sending
- ❌ **Error** - Check your connection

If sync fails, check:
1. Do you have internet?
2. Is the server accessible?
3. Are you still logged in?

Contact your project manager if problems persist.
:::

## What you did

You installed Formulus, connected it to your project, filled in and submitted a form, and synced it to the server. Your phone keeps working without internet; anything you submit offline syncs the next time you connect.

## Next Steps

Congratulations! You've successfully submitted your first form. Now:

1. **[Everyday tasks in Formulus](/docs/collector/everyday-tasks)** - Drafts, past submissions and field tips
2. **[Learn about the app features](/docs/using/formulus-features)** - Explore what Formulus can do
3. **[Understand working offline](/docs/using/working-offline)** - Maximize battery and storage
4. **[Get help with issues](/docs/using/troubleshooting)** - Find solutions to common problems
5. **[Check the FAQ](/docs/getting-started/faq)** - Common questions answered

## Need Help?

- **App issue?** → [Troubleshooting Guide](/docs/using/troubleshooting)
- **Question about syncing?** → [Syncing Data](/docs/using/synchronization)
- **Need community help?** → [Get Help](/docs/community/getting-help)
- **Contact your project manager** → They know your specific project setup

---

:::tip Pro Tip
Most issues can be resolved by:
1. Checking your internet connection
2. Restarting the app
3. Syncing manually

If problems persist, contact your project manager.
:::

**Happy collecting!** 📱📊
