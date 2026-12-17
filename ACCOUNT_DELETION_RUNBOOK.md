# Account Data Deletion Runbook

**Status:** request intake exists; automatic end-to-end deletion is not implemented.  
**Purpose:** operational checklist for reviewing and processing an authenticated account deletion request without deleting another user's data.

## 1. Current request intake

The signed-in Account → Security control submits an authenticated, rate-limited request. The request is recorded in the Messenger D1 database in `privacy_deletion_requests` with the account ID, username, request ID, status and timestamps. A `pending` row means the request was received; it does **not** mean the account or its data has been deleted.

Do not mark a request `completed` merely because the request row exists or because the main account JSON file has been removed.

## 2. Identify the account safely

Before processing:

1. Match the request's account ID and username against the account record.
2. Confirm the request is still pending and belongs to that account.
3. Record the immutable account ID, current username, linked Google subject (if present), saved conversation IDs and image-generation object keys.
4. Re-check the username and account ID before every destructive operation. Never use a display name as an ownership key.
5. Do not copy passwords, tokens, message bodies or other account content into operational logs.

## 3. Active application stores to inspect

### Private `redlighte-data` repository

Inspect and process only paths belonging to the account:

- `users/<username>/data.json` — account record, settings, chat index, game progress and Game social state.
- `users/<username>/memory.json` — explicit Memory records.
- `users/<username>/pulse.json` — Redlighte Now/Pulse context.
- `vault/<username>.json` — Vault collections, items and trash.
- `profiles/<account-id>/adaptive-profile.json` — adaptive profile keyed by immutable account ID.
- `google-accounts/<hashed-google-subject>.json` — linked Google-account mapping, if one exists.
- `device-input/<username>.json` — check for any legacy record; the 18 known legacy JSON files were removed from the current main tree, but their old commits may still exist.

Also remove references to the deleted username from other users' Game social records where applicable: friends, incoming/outgoing requests, challenges and likes on another user's posts. Do not delete another user's account file or posts.

### Messenger D1 (`MESSENGER_DB`)

Inspect the account's rows in:

- `users`, `conversation_members`, `conversation_user_settings`
- `messages` authored by the account, and dependent replies/pins
- `message_requests`, `message_request_messages`, `groups_invites`, `blocks`
- `idempotency_keys`, `auth_session_versions`, `image_generation_usage`

Remove the deleted user's profile, authored messages and account-specific relationships. Preserve other participants' account records and messages. For shared conversations, remove the deleted member and their authored content without deleting unrelated participants' data. Delete a conversation only when no other members or records need it.

### Articles D1 (`ARTICLES_DB`)

Inspect and remove the account's rows from:

- `article_likes`
- `article_comments`
- `article_bookmarks`
- `article_reading_history`
- `article_user_preferences`

Do not delete shared article records or other users' engagement.

### OAuth D1 (`OAUTH_DB`)

Revoke/remove account-linked authorization codes, access tokens and refresh tokens by immutable `account_id`. Do not delete OAuth client registrations belonging to other applications.

### Durable Objects

Inspect account-scoped state in:

- `ROOM_INDEX` provides the current room-name candidate list; query each listed `ROOMS` object for the account's owner/member role. This scan does not discover orphaned or unindexed Room objects.
- `PRESENCE` includes received invitations and, for invitations created after sender-side indexing was introduced, sent-invitation references with the counterpart username needed to locate the other Presence object. Remove each relationship reference from both sides. Older sent invitations may only be present in recipient Presence objects.
- `CONVERSATIONS`: objects are addressed by `<account-id>:<conversation-id>`; use the account's saved chat IDs to locate them.
- `IMAGE_STORAGE`: image objects are addressed by the object keys recorded in `image_generation_usage`.
- `ROOMS` and `ROOM_INDEX`: remove the account's memberships, identity and authored Room chat entries. If the account owns a shared room, transfer ownership safely to a remaining member or close it only when no other members remain.
- `PRESENCE`: remove invitations and presence state that identify the account.
- `LIVE_SHARE`: disconnect the account's live-share socket/state without disrupting other participants.

A Durable Object cleanup must be idempotent and must not erase a shared room or another user's conversation.

## 4. Verification before completion

- Confirm the account's private files are absent from the current data-repository tree.
- Confirm the Google mapping is absent when the account had linked Google.
- Confirm account-owned rows are absent from each D1 database.
- Confirm conversation and image Durable Objects for the account no longer return stored content.
- Confirm Room memberships/invitations and Game social references no longer identify the account.
- Confirm the account cannot create a new session and existing sessions are revoked.
- If any store cannot be reached or verified, keep the request pending and record a non-sensitive operational error. Do not mark it complete.

## 5. Important limits

- **Git history:** deleting a file through GitHub's contents API removes it from the current branch, but earlier commits may still contain it. Purging that history requires a separate repository-history rewrite and force-push. That operation changes commit hashes for the shared data repository, affects every clone and must be planned and explicitly approved; it is not part of ordinary file deletion.
- **Backups and platform logs:** retention and purge behavior for GitHub history, Cloudflare backups/logs and other provider-held copies has not been fully verified. Do not promise immediate erasure from those systems.
- **External providers:** Redlighte can remove its own Google mapping and stop using a linked identity, but it cannot directly erase Google, YouTube, news-publisher or arbitrary Room-host records. Those providers apply their own policies.
- **Legal/operational retention:** any exception must have a documented reason, limited scope and retention period. Do not invent a retention period.

## 6. Completion rule

A request may be marked completed only after every active application store in section 3 has been processed and verified, any required cross-user references have been cleaned, and the remaining history/backup/provider limitations have been disclosed to the requester. Until then, leave it pending.

This runbook documents the current manual process. It does not claim that automatic deletion, Git-history purging or provider-side erasure is already available.


## Username history review

Before reviewing username-keyed Durable Objects, record `user.usernameHistory` and `user.usernameHistoryComplete` from the account record. Query `PRESENCE` objects and Room ownership/membership using each recorded alias; the preview currently scans at most 20 aliases. If history is absent, invalid or not explicitly complete, treat the inventory as incomplete. Do not infer prior aliases or guess Durable Object IDs. This still does not discover orphaned/unindexed Room objects or older sent invitations stored only on recipients' Presence objects.
