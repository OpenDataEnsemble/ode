---
sidebar_position: 5
---

# Sync your data

How to sync observations between Formulus and your Synkronus server, check sync status, change sync settings and fix sync problems. For how the protocol works under the hood, see [How sync works](/docs/explanation/how-sync-works).

## Sync Status

Observations have a synchronization status indicating their state:

| Status | Meaning | Description |
|--------|---------|-------------|
| **Draft** | Unsaved | Currently being edited in form |
| **Pending** | Saved, waiting | Observation saved locally but not yet synced |
| **Syncing** | In progress | Actively syncing to server |
| **Synced** | Complete | Successfully synchronized with server |
| **Error** | Failed | Sync failed (will be retried) |
| **Conflict** | Conflicted | Sync conflict detected (awaiting resolution) |

**User-visible actions:**
- Observations in **Pending** state show sync icon
- Observations in **Error** state show warning icon
- User can tap to retry or view details

## Offline-First Behavior

### Working Offline

When offline, Formulus is fully functional:

- ✅ View all previously synced observations
- ✅ Create new observations
- ✅ Edit existing observations
- ✅ Take photos and record media
- ✅ Fill out forms normally
- ✅ Everything stored locally

All changes are saved locally in WatermelonDB (SQLite database).

### Automatic Sync When Online

When network becomes available:

1. App detects connectivity
2. Automatically triggers sync
3. Pushes all pending changes
4. Pulls latest from server
5. Syncs attachments
6. Updates UI with latest data

User doesn't need to do anything—it just happens.

### Manual Sync Options

Users can also manually trigger sync:

1. **Menu → Sync Again** - Force immediate sync
2. **Settings → Sync Options** - Configure auto-sync interval
3. **Sync Button** - Tap button to sync (if available)

## Sync Settings

Users can configure when sync runs (interval, Wi-Fi vs cellular). **Page and batch sizes are automatic** — there is no network-quality picker. See [How Formulus sizes each request](/docs/explanation/how-sync-works#how-formulus-sizes-each-request).

### Auto-Sync Interval

```
Settings → Sync Area → Auto-Sync Interval

Options:
  • Every 5 minutes
  • Every 15 minutes  
  • Every hour
  • Daily
  • Disabled (manual only)
```

### Data Usage

```
Settings → Sync Area → Mobile Data

Options:
  • Always (Wi-Fi and cellular)
  • Wi-Fi only
  • Never (manual only)
```

### Notifications

```
Settings → Sync Area → Notifications

  □ Notify on sync complete
  □ Notify on sync errors
  □ Notify on conflicts
```

## Troubleshooting Sync Issues

### "Sync Failed" Error

**Check these:**

1. **Network connectivity**
   - Are you connected to Wi-Fi or cellular?
   - Can you browse the web?
   - Is firewall blocking the app?

2. **Server accessibility**
   - Is the server running?
   - Can you reach the server URL?
   - Test: Open browser, go to `https://synkronus.your-domain.com/health`

3. **Authentication**
   - Are your credentials correct?
   - Has your password been changed?
   - Try logging out and back in

4. **Storage space**
   - Do you have space on your device?
   - Check: Settings → Storage → Available space

5. **Server logs**
   - Contact administrator
   - Check server logs for error messages

### "Conflict Detected" Error

**Options:**

1. **Accept current version** - Keep your local changes
2. **Discard changes** - Revert to server version
3. **Review history** - Compare both versions and choose

Once resolved, sync will complete normally.

### Observations Not Syncing

**Check:**

1. Are observations marked as "Pending sync"?
2. Is the observation a draft? (Drafts don't sync)
3. Try manual sync - tap "Sync Now"
4. Check app logs - Settings → Debug → View logs

### Attachments Not Uploading

**Check:**

1. Is observation synced? (Attachment sync happens after)
2. Is the file valid? (Corrupted files may fail)
3. Do you have enough storage on server?
4. Try syncing again - sometimes network timeout requires retry

## How to Monitor Sync

### In the App

1. **Sync Status** - Check observations list for sync icons
2. **Sync Activity** - Tap sync button to see progress
3. **Last Sync** - Settings shows last successful sync time

### On the Server

Administrators can:

1. View sync logs - `docker compose logs synkronus`
2. Check database - Query observations and change_id values
3. Monitor conflicts - View conflicts table for issues
4. Export data - Use CLI to export synced observations

## Next Steps

- [Working Offline](/docs/using/working-offline) - How to work without internet
- [Data Management](/docs/using/data-management) - View and organize synced data
- [Troubleshooting](/docs/using/troubleshooting) - Fix sync issues
- [Architecture: Sync Protocol](/docs/development/architecture#sync-protocol) - Technical details

## Related Content

- [Architecture](/docs/development/architecture) - System overview
- [Formulus Features](/docs/using/formulus-features) - Mobile app capabilities
- [API: Sync Endpoints](/docs/reference/rest-api/sync) - Technical API reference
- Explore [API endpoints](/docs/reference/rest-api/overview) for sync operations

