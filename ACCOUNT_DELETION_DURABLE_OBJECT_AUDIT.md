# Durable Object Inventory for Account Deletion

**Status:** source-level inventory only; live namespace instances have not been enumerated.  
**Scope:** the six active Durable Object bindings in `wrangler.jsonc`. This document does not add runtime routes or perform deletion.

## Executive summary

The Worker has six active Durable Object bindings: `ROOMS`, `PRESENCE`, `ROOM_INDEX`, `LIVE_SHARE`, `CONVERSATIONS`, and `IMAGE_STORAGE`. They represent different ownership boundaries. Five contain persistent state or indexes; `LIVE_SHARE` is an in-memory signaling hub, and `PRESENCE` combines persisted invitations with in-memory WebSocket connections.

A namespace binding is not itself a user's data. In particular, Room objects and the global Room index can contain information about multiple people. Deleting a namespace object wholesale based only on one account's identity could erase other users' content or access.

## Active namespace inventory

| Binding / class | Object ID strategy observed in source | State observed in source | Account-deletion boundary |
| --- | --- | --- | --- |
| `ROOMS` / `RoomDurableObject` | `idFromName(roomId)`; the room name is the key | A persisted `room` record: owner, members, room chat, shared content URL/title/provider, playback state, fullscreen and live-view state. The room code limits chat history and exposes a recent subset. | **Shared object.** Remove only the account's member identity and its authored chat entries after a retention decision. If the account owns the room, ownership transfer or a carefully authorized room closure is required. Never delete a room merely because its owner requested account deletion while other members still depend on it. |
| `PRESENCE` / `PresenceDurableObject` | `idFromName(username)) | Persisted invitation list (including sender, target, room ID, status and expiry); WebSocket connections are held in memory. | Account-keyed by username. Remove invitations where the account is sender or target, and close its live connection. Do not remove another user's invitations or presence object. Username changes mean historical keys may need separate discovery. |
| `ROOM_INDEX` / `RoomIndexDurableObject` | Singleton `idFromName('global')` | One `rooms` map containing room names, owner objects and timestamps. | **Global shared index; a global singleton.** Remove or update only entries proven to belong to the account, and coordinate with each corresponding `ROOMS` object. Never delete the singleton object or replace the entire map during one account's deletion. |
| `LIVE_SHARE` / `LiveShareDurableObject` | `idFromName(roomId)` | In-memory map of connected sockets keyed by username; signaling messages are forwarded between participants. No persisted storage reads/writes were found in this class. | Shared, room-scoped, ephemeral state. Disconnect only the account's socket(s); do not clear the room's signaling object or other participants' connections. A disconnected socket may already have disappeared. |
| `CONVERSATIONS` / `ConversationContextDurableObject` | AI chat: `idFromName(accountId + ':' + conversationId)`; Messenger realtime: `idFromName('messenger:' + conversationId)` | AI chat objects persist a `conversation` record containing summary, message count and recent message content. Messenger uses the same class/namespace for WebSocket acceptance and message broadcast; its Messenger path does not write the AI `conversation` record in the inspected implementation. | AI context is account-scoped by immutable account ID plus saved conversation ID. Messenger IDs are conversation-scoped and shared: D1 membership/retention rules must decide what to do; do not delete a Messenger conversation object just because one member leaves. |
| `IMAGE_STORAGE` / `ImageStorageDurableObject` | `idFromName(objectKey)` | Image bytes are stored as chunks plus metadata. A 30-day alarm deletes stored content. The object key is written to `image_generation_usage` rows with the owning `user_id`. | Account-scoped discovery must begin from the account's rows in `MESSENGER_DB.image_generation_usage`; delete only object keys proven to belong to that immutable user ID. Do not guess keys or scan by username. |

## Migration history and inactive class

The Wrangler migration history also contains `DownloaderQueueDurableObject` in migration `v5-downloader-queue`, followed by `v6-remove-downloader-queue` which declares it deleted. It is not an active binding in the current configuration and must not be treated as a current account data store without separate evidence.

## Source-backed findings and limits

- The six active binding/class pairs above are read from `wrangler.jsonc` and their class implementations.
- Shared Room objects may contain multiple users' identities and authored content. Room and Live Share IDs are based on room names, Presence IDs on usernames, AI conversation IDs on immutable account ID plus conversation ID, Messenger realtime IDs on a `messenger:` prefix plus conversation ID, and image storage IDs on D1-recorded object keys.
- The global Room index is one shared object. It is not an account-owned object. Its current room-name list can be used to query each known Room object for a single account's membership role and member count; this does not reveal other members' identities.
- No live namespace enumeration is implemented in the repository code inspected here; it does not provide a complete live namespace-instance listing or a verified inventory of every object ID already created in production. This is a source-level map of addressing and data shape, **not a count of live objects**.
- Room membership scanning is limited to the names currently present in the global Room index. Orphaned or unindexed Room Durable Objects cannot be discovered through that index.
- Inviter-side invitation records are mirrored to the sender's current Presence object for new invitations, with the counterpart username retained as a minimal relationship identifier. Older invitations may exist only in recipient Presence objects, and historical usernames or renamed-user Presence objects remain undiscovered.
- A source audit cannot establish that all old IDs, renamed-user Presence objects, orphaned image objects, historical Room entries, or provider-side backups have been found.
- The current account deletion preview must continue to report Durable Objects as not fully enumerated and canExecute remains false.

## Required work before a deletion executor

1. Build an authenticated, read-only per-account candidate manifest from authoritative sources: saved AI conversation IDs, D1 image usage object keys, account username history/aliases if available, all current global Room index names followed by per-Room membership checks, and D1 Messenger memberships.
2. For every candidate, verify ownership using immutable account ID where possible; username-only matches must be treated as weaker evidence and reviewed.
3. Classify each candidate as account-exclusive, shared, global-index, or ephemeral. Require an explicit policy for authored Room chat and Messenger content in shared conversations.
4. Add dry-run tests for owner deletion with remaining Room members, shared Messenger conversations, multiple invitations, username changes, orphaned image rows, and missing/unreachable objects.
5. Only after the manifest is complete, design a resumable, idempotent executor with per-store verification. No namespace-wide `deleteAll` or whole-object deletion is permitted for shared/global objects.

## Safety boundary

This audit is documentation and test coverage only. It does not enumerate production namespace instances, change Worker behavior, alter any user record, close sockets, delete objects, or make account deletion executable.

## Username history coverage

New manual and Google-created accounts initialize `user.usernameHistory`. Username changes append both the previous and new names. The read-only deletion preview uses up to 20 recorded aliases to query username-keyed Presence objects and match owners/members in indexed Room objects.

Existing accounts without an explicit complete-history marker are conservatively treated as incomplete. Previous names from renames that occurred before history tracking was introduced cannot be reconstructed reliably from the current account record; no automatic backfill is claimed. This does not resolve orphaned/unindexed Room objects, historical aliases missing from legacy records, or old inviter-side invitation records that exist only in recipient Presence objects.
