---
title: ODE Desktop privacy policy
sidebar_position: 5
---

# ODE Desktop privacy policy for Windows and macOS

## What ODE Desktop does

ODE Desktop lets you work with field observations on your Windows PC or Mac. You choose a workspace folder and can connect a profile to a Synkronus server. The person or team that runs your project decides what the forms ask, who can use the project data and how long to keep it.

If you took part in a survey and want to see, correct or remove your information, contact the team that collected it. They can identify the project and locate the relevant records. Please do not send survey responses or participant details to a public support forum.

## What stays on your computer

**Your profile.** The app saves your profile name, workspace location, server address, username and preferences. These settings let you reopen the right workspace and connect to the right server. When you save a password, the app uses the operating system’s credential store, such as Keychain on macOS, when available. It also keeps session tokens in the app’s local browser storage so it can resume or refresh your session.

**Your workspace.** The app stores observations in a local SQLite database. Depending on the project, a record may include names, survey responses, dates, locations, author or device identifiers and other personal information. Your workspace can also contain forms, custom apps and attachments such as photos, audio and documents. The app reads these files to show, edit and export your records.

**Folder access on Mac.** In the TestFlight and Mac App Store versions, you choose the workspace folder that ODE Desktop can read and write. The app saves a bookmark in its local preferences so it can reopen that folder after a restart. If the folder moves or the drive is disconnected, the app may ask you to select the original folder again.

**Copies you make.** Exporting writes data to a folder you select. You can include attachments and records that have not yet been sent to the server. A workspace backup creates a separate ZIP archive. People and programs with access to those folders may be able to read the files. A shared or cloud-synchronised folder can also make copies elsewhere.

## When information leaves your computer

- **Your project server.** ODE Desktop uses the URL in your profile for authentication, session renewal, server checks and data exchange. Signing in sends credentials or session information to that server. Opening or switching profiles can also trigger an automatic sign-in using a saved password or session token. Pulling downloads records. Pushing sends local changes and associated attachments. The server operator and people authorised by the project may have access to this information. Use a trusted HTTPS server and check the active profile before syncing.
- **Maps.** When you open a map, the app requests map images from OpenStreetMap. Those requests reveal your network address and the approximate map area and zoom level being viewed. See the [OpenStreetMap Foundation privacy policy](https://osmfoundation.org/wiki/Privacy_Policy).
- **Fonts and icons.** When the interface loads, it may request fonts and icons from Google Fonts. Those requests can disclose your network address and browser information to Google. See [Google’s privacy policy](https://policies.google.com/privacy).
- **Custom apps and local tools.** The Windows app and the Mac download from GitHub include Workbench and local tools. Project apps and extensions in Workbench may contact services chosen by their authors. If you allow a local tool to read or export records, the program using that tool may receive the results. For example, a connected AI assistant may send those results to its provider. Review the project’s instructions and the program’s privacy terms before granting access. Check the profile’s local tools settings to control data access, authoring and publishing. The TestFlight and Mac App Store versions omit Workbench and the command-line tool.

## If you test a beta through TestFlight

Apple automatically collects crash logs and usage information and shares them with the ODE Desktop team. You can also send feedback, including screenshots, through TestFlight. Apple shares that feedback with the team. If you joined by email, the team can see your name and email address. The team can use these reports to investigate problems and improve the app.

Use sample data when testing. Before sending feedback, remove participant details, passwords and other sensitive information from your comments and screenshots. See [Apple’s TestFlight privacy notice](https://www.apple.com/legal/privacy/data/en/test-flight/) for details.

## Your choices and how to remove information

1. Open **Profiles** to see which server and workspace you are using. Open **Observations** to inspect records and **Export** to make a copy when authorised.
2. Select **Clear saved password** in Profiles to remove the stored password. An existing session may still be active. Ask your server administrator to revoke access if a device is lost or shared.
3. Deleting a profile removes its configuration and local session and attempts to clear its saved password. The app requires at least one profile. Removing a profile leaves the workspace and any exports or backups on disk.
4. Follow your project’s retention instructions for local files. Before removing a workspace, check for records that have not been synced and confirm that you are allowed to remove the files. Server records and copies held by other people or services must be managed separately.

Use a protected user account, device encryption and restricted folder permissions for sensitive projects. Keep the same protections on backups and exported files.

## Questions

For questions about ODE Desktop, email [hello@opendataensemble.org](mailto:hello@opendataensemble.org). For access to project data or information about its retention, contact the project team or server administrator directly.
