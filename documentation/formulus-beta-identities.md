# Formulus beta and stable side by side

Recommendation: use a disposable device and the production app identity for the release upgrade gate. Consider a distinct beta identity only if field teams need to test on daily devices and publishers can support separate app records, signing, branding, and test infrastructure.

| Area | Android | iOS |
| --- | --- | --- |
| App identity and updates | Production application ID is org.opendataensemble.formulus. A beta suffix creates a separate install. An in-place release test needs the production identity, a compatible signing certificate or accepted lineage, and a higher version code. | The current Xcode target derives its bundle identifier from Formulus. A separate beta needs its own identifier and provisioning and a separate TestFlight app record if distributed there. TestFlight on the stable identity exercises replacement and migration. |
| Databases, files and WebView | Separate app identities get distinct app-private data. Within one installation, Formulus uses profile-specific SQLite names, Documents subdirectories, WebView state and attachment paths. Profile switches alone should not be used as a boundary for untrusted custom apps. | Separate app containers isolate SQLite, Documents, attachments and default WebKit state. Avoid shared app groups or WebKit stores between variants. Use distinct production and test Synkronus profiles and accounts. |
| Credentials and backup | App identity scopes the Android Keystore. The current manifest disables normal app backup. Confirm device transfer behavior on supported devices and keep the beta out of any production restore path. | Keep the default app-specific keychain access groups separate and avoid shared credential entitlements. Keychain entries can survive uninstall, so verify reinstall behavior separately from file deletion. Verify backup and restore handling for both app identities before claiming isolation. |
| Links and notifications | Review merged manifest authorities, intent filters, URL routing, notification channels and notification taps for the beta variant. A distinct app label and icon help prevent testers from granting permissions or opening a test link in stable. | Audit registered URL schemes, associated domains, notification permissions and APNs topics before enabling them. Use separate routing for beta links and notifications, and distinguish the beta icon and display name. |
| Removal and maintenance | Remove only the beta package after confirming its synthetic data has synced or is disposable. Recheck production drafts, attachments and sign-in. Both variants need version, signing, device and distribution coverage. | Remove only the beta app record from the device. Verify stable storage and sign-in are intact and check the beta keychain on reinstall. An additional app record and entitlement/provisioning lifecycle need publisher ownership. |

Verified from source: application IDs and version configuration in formulus/android/app/build.gradle and formulus/ios/Formulus.xcodeproj/project.pbxproj, Android backup flag in AndroidManifest.xml, and profile-specific paths, credential services and database handling under formulus/src/profiles. No native coexistence, backup/restore or uninstall experiment was performed. Do not register identifiers or change production provisioning until the publisher approves scope and owns the additional release channel.

## Disposable-device acceptance

1. On disposable Android and iOS devices, create a different synthetic draft
   and attachment in each installation. Use distinct test accounts and servers.
2. Restart both installations. Check draft contents, attachment hashes,
   notification and link routing, and sign-in state.
3. Remove only the beta. Confirm the stable draft, attachment and session are
   intact. Reinstall beta and check for unexpected restore or credential reuse.
4. In a separate run, upgrade an installation using the production identity.
   Verify migration, draft recovery, attachment integrity and continued sign-in.

Side-by-side testing requires approved beta identities and signed builds.
The production-identity upgrade remains necessary even with a separate app.

## References

- [Formulus native build and version rules](../formulus/android/ANDROID_RELEASE.md)
- [Android application identity](https://developer.android.com/build/configure-app-module)
- [Apple keychain access groups](https://developer.apple.com/documentation/security/sharing-access-to-keychain-items-among-a-collection-of-apps)
