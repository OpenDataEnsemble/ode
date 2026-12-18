---
sidebar_position: 2
---

# How sync works

This page explains what happens when Formulus synchronizes with Synkronus, and why the protocol is designed this way. To sync a device, check its status or fix a failed sync, see [Sync your data](/docs/using/synchronization).

## Overview

ODE uses a robust bidirectional synchronization protocol designed for offline-first operation:

- **Offline Support**: Works completely offline; syncs when connectivity returns
- **Incremental Updates**: Only sends/receives changed data
- **Conflict Detection**: Automatically detects when the same record is modified in multiple places
- **Attachment Handling**: Separate, efficient synchronization for binary files
- **Idempotent Operations**: Safe to retry failed syncs without duplication
- **Client-Controlled**: Clients track what they've seen; server provides only new changes

## Synchronization Process

### When Sync Happens

**Automatic:**
- App starts (if network available)
- After creating or editing an observation
- When network connectivity changes to available
- Based on background sync schedule

**Manual:**
- User triggers sync from app menu
- User taps "Sync Now" button

### Two-Phase Sync

ODE separates synchronization into two independent phases:

#### Phase 1: Observation Data Sync

Syncs observation records (forms) and their metadata:

1. **Pull Phase** - Get new/updated observations from server
   - Client asks: "Give me everything changed since I last checked"
   - Server returns observations with `change_id` > client's last seen value
   - Client applies changes to local database
   - Client updates its last seen `change_id`

2. **Push Phase** - Send local observations to server
   - Client sends unsynced observations in small batches
   - Each `POST /api/sync/push` request has one `transmission_id` for the whole batch. Reuse it when retrying the same request.
   - Server validates and stores observations
   - Server returns success/failure for each record
   - Client marks successfully synced observations

**Why this approach:**
- Observations and attachments are independent
- Failure in attachment sync doesn't block observation sync
- Handles slow networks and partial transfers
- Allows incremental attachment sync

#### Phase 2: Attachment File Sync

Syncs binary files attached to observations (photos, audio, documents):

1. **Download Phase** - Get new attachments from server
   - After pull phase, client checks which attachments are referenced
   - For each missing attachment, download from server
   - Store file locally
   - Mark as synced

2. **Upload Phase** - Send local attachments to server
   - Client maintains list of un-uploaded attachments
   - Periodically upload each file to server
   - Once successful, remove from local pending queue
   - Mark as synced

## How Formulus sizes each request

Formulus does not expose a network-quality setting. Every device starts with **small** pages so a first attempt can finish on slow radio, then grows on a good link:

| Direction | First attempt | Smallest (poor radio) | Largest (good link) |
|-----------|---------------|------------------------|---------------------|
| Pull (download observations) | 32 | 1 | 500 |
| Push (upload observations) | 4 | 1 | 100 |

- Fast pages grow; slow or failed pages shrink (halve), down to one observation at a time.
- Photos and other attachments download **one at a time**. Observation JSON can finish while photos are still pending.
- There is nothing to configure in Settings for this.

A reverse proxy in front of Synkronus must allow long transfers (about **10 minutes**). See [Server Architecture for IT](/docs/guides/server-architecture-for-it).

## Understanding the Sync Algorithm

### Change Detection with `change_id`

ODE uses a cursor-based change detection approach—not timestamps or version numbers.

**How it works:**

1. **change_id**: Each record has a strictly increasing value assigned by the server
   ```
   Record A: change_id = 100
   Record B: change_id = 101
   Record C: change_id = 102
   ```

2. **Client Tracking**: Client remembers the last `change_id` it saw
   ```
   Last sync: saw change_id = 100
   → Only fetch records with change_id > 100
   ```

3. **Server pull**. The client sends its cursor in the JSON body of `POST /api/sync/pull`.

   ```json
   {"client_id": "device-42", "since": {"version": 100}}
   ```

   The server returns changes after 100. If `has_more` is true, use the response’s `change_cutoff` as `since.version` in the next request.

**Advantages:**
- No dependency on system clocks (which can be wrong on mobile devices)
- No ambiguity about ordering
- Enables clean pagination and deduplication
- Works reliably across time zones
- Handles clock skew and DST changes
- Enables efficient incremental sync

### Conflict Detection with Hashing

Each observation has a cryptographic hash to detect conflicts:

```
Observation data (form responses):
{
  "name": "John Doe",
  "age": 25,
  "location": {"lat": 0.123, "lng": 109.456}
}

Hash: SHA256 of (data + schemaType + schemaVersion)
→ f7d8e9c2a1b3...
```

**Conflict Detection:**

1. **Server stores**: hash of original observation
2. **User edits** on Device A
3. **User edits** on Device B  
4. **Both sync** to server
5. **Server compares**:
   - Device A's hash vs. stored hash → matches (Device A got original)
   - Device B's hash vs. stored hash → different (Device B got different version)
   - **Conflict detected!**

**Resolution:**
- Server accepts the push with a warning
- Previous version moved to conflicts table
- Client can review history and re-sync if needed

## Attachment Synchronization

### Upload Flow

When you create/edit an observation with attached files:

1. **Local save**: Observation + file stored locally
2. **Pending tracking**: File marked as "pending upload"
3. **Observation sync**: Observation synced first
4. **File upload**: File uploaded to server separately
5. **Cleanup**: File removed from pending queue once successful

### Download Flow

When you receive observations with attachments from server:

1. **Pull phase**: Observation metadata receives
2. **Attachment detection**: Check if observation references files
3. **Download check**: Skip if file already present locally
4. **Tracking**: Mark file as "pending download"
5. **File download**: Download file from server
6. **Storage**: Save to local file system
7. **Cleanup**: Remove from pending queue

### Attachment Design

- **Immutable Files**: Files cannot be changed once uploaded
- **New Version**: If content changes, create new file with new ID
- **Prevents Conflicts**: Immutability eliminates sync conflicts
- **Simple Design**: No need to sync file updates

**Example:**
```
Original observation:
{
  "photo_id": "abc-123.jpg"  ← File uploaded
}

Later, user wants different photo:
{
  "photo_id": "def-456.jpg"  ← New file, new ID
}
```

## Conflict Resolution

### What Triggers a Conflict?

A conflict occurs when:

1. Observation created on Device A
2. Device A syncs to server
3. User modifies on Device B and Device B syncs first
4. Device A's sync detects the difference
5. Server flags as conflict

### How Conflicts Are Resolved

**Automatic:**
- Server accepts the newer push
- Older version stored in conflicts table
- Sync completes (with warning)

**User Resolution:**
- User notified of conflict
- Can review both versions
- Choose which version to keep
- Re-sync decision

**Generally:**
- Last-write-wins in most cases
- Hash mismatch alerts user to potential conflicts
- System designed to minimize conflicts through offline work then sync
