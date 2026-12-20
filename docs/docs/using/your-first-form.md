---
sidebar_position: 2
---

# Your First Form

This guide walks you through creating and submitting your first form using ODE.

## Prerequisites

Before starting, ensure you have:

- Formulus app installed and configured
- A disposable or isolated Synkronus test server and an admin account for it

## Creating a Form

A published form needs two files: `schema.json` defines what to collect, and `ui.json` defines how the fields appear.

### Basic Form Example

Save this sample in `forms/basic-survey/schema.json`:

```json
{
  "type": "object",
  "properties": {
    "name": {
      "type": "string",
      "title": "Full Name"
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

Save this companion file in `forms/basic-survey/ui.json`. Its controls point to the two properties in the schema.

```json
{
  "type": "VerticalLayout",
  "elements": [
    { "type": "Control", "scope": "#/properties/name" },
    { "type": "Control", "scope": "#/properties/age" }
  ]
}
```

### Package the Form

In the same folder that contains `forms/`, create `app/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>First form</title>
  </head>
  <body>
    <h1>First form</h1>
    <p>Open the Forms tab to start basic-survey.</p>
  </body>
</html>
```

Organize the files like this:

```text
first-form/
├── app/
│   └── index.html
└── forms/
    └── basic-survey/
        ├── schema.json
        └── ui.json
```

From inside `first-form/`, run:

```bash
zip -r first-form.zip app forms
```

If you use a file manager, select the `app` and `forms` folders together and compress them into `first-form.zip`. When you open the ZIP, `app/` and `forms/` should be at its root.

### Publish the Bundle

Use a disposable or isolated test server. Activating this sample changes the bundle that devices connected to that server can download.

1. Open the Synkronus Portal for your test server and sign in as an admin.
2. Open **App Bundles** and make sure **Auto-activate** is checked.
3. Select **Upload Bundle**, then choose `first-form.zip`.
4. Wait for the uploaded version to show **Active**. Note its version number so you can check it on the device.

See the [app bundle format](/docs/reference/app-bundle-format#form-specifications) for more about the form files and the [app bundle publishing reference](/docs/reference/rest-api/app-bundle) for how uploads and activation work.

## Install the Bundle in Formulus

1. In Formulus, use a profile connected to the same Synkronus test server.
2. Open **Sync**. Under **App bundle**, wait for **Update available**, then tap **Update**.
3. When the update finishes, check that the installed version matches the active version you noted in the Portal.

**Update** installs the app bundle and its forms. Observation synchronization is a separate action on the **Sync** tab.

## Filling Out the Form

1. Open the **Forms** tab and find `basic-survey`.
2. Tap the plus button labeled **New observation** on that row.
3. Confirm that **Full Name** and **Age** are visible. Seeing both fields means the published form is ready to use on your device.
4. Fill out the form, review your entries, and submit it.

## Submitting Observations

When you submit a form, an observation is created. The observation contains:

- The form data you entered
- Metadata such as creation timestamp
- A unique identifier
- Sync status

Observations are stored locally on your device and synchronized to the server when connectivity is available.

## Verifying Submission

To verify that your observation was created:

1. Check the app's observation list
2. Verify the observation appears with a "synced" status after synchronization
3. Query the server API to confirm the observation was received

## Next Steps

- Learn about [form design](/docs/guides/form-design) to create more complex forms
- Explore [data management](/using/data-management) features
- Understand [synchronization](/using/synchronization) in detail

