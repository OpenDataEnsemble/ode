---
sidebar_position: 2
---

# Client Configuration

Configuration options for ODE clients (Formulus, Formplayer, ODE Desktop).

## UI language (Formulus)

**Settings → Language** controls ODE-owned UI strings (shell, Formplayer chrome, validation messages).

| Option | Behavior |
|--------|----------|
| **Auto (device)** | Use device language when an ODE catalog exists (`en`, `pt`, `fr` in v1) |
| **English / Português / Français** | Fixed UI locale |

**Precedence** when resolving the active locale for Formplayer:

1. Formulus Settings (or ODE Desktop Form Preview language control)
2. If Auto → device language
3. Custom app `app.config.json` → `defaultLocale` (optional)
4. Fallback `en`

The resolved locale is passed to Formplayer as `params.locale`. It is **not** stored on observation JSON.

Advanced: `openFormplayer(formType, observationId, { locale: 'pt', ... })` may override for a single session.

## Server connection (Formulus)

The Formulus mobile app is configured through the app settings interface.

### Server URL

Enter the URL of your Synkronus server:

<Tabs>
  <TabItem value="development" label="Development">

**Physical Device**: `http://192.168.1.100:8080` (your machine's IP address)

**Android Emulator**: `http://10.0.2.2:8080` (special IP for emulator)

**iOS Simulator**: `http://localhost:8080` or your machine's IP address

  </TabItem>
  <TabItem value="production" label="Production">

**HTTPS URL**: `https://synkronus.your-domain.com`

**Custom Port**: `https://synkronus.your-domain.com:8443` (if using non-standard port)

  </TabItem>
</Tabs>

### Authentication

Configure authentication credentials:

1. **Username**: Your user account username
2. **Password**: Your user account password
3. **Server URL**: As described above

The app stores credentials securely and uses them for API authentication.

### Sync Settings

Configure synchronization behavior:

- **Auto-sync**: Enable automatic synchronization when connectivity is available
- **Sync interval**: How often to check for sync (default: every 15 minutes)
- **Sync on app start**: Automatically sync when the app is opened
- **Sync on observation save**: Sync immediately after saving an observation

## Custom application configuration

Optional `defaultLocale` in [`app.config.json`](/docs/guides/custom-applications#appconfigjson):

```json
{
  "name": "My Study",
  "version": "1.0.0",
  "defaultLocale": "pt",
  "theme": { ... }
}
```

Used when the user selects **Auto** and the device language is not in ODE catalogs.

## Form-level translations

Form field labels are **not** configured here. Authors embed optional `translations` objects in each form's `ui.json`. See [Form translations](/guides/form-translations).

## Related content

- [Form translations](/guides/form-translations)
- [Server configuration](/docs/reference/configuration/server)
- [Custom applications](/guides/custom-applications)
