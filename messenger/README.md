# Redlighte Messenger

Independent Persian-first PWA under `/messenger/`.

## Architecture
- Account identity is shared with Redlighte. Messenger uses the canonical `readSession` verifier exported by `worker/index-core.js`; it does not duplicate passwords or sessions.
- D1 binding: `MESSENGER_DB` (database `redlighte-messenger`) stores conversations, memberships, messages, requests, blocks, group invites, per-user settings and official feed fallback.
- Realtime: the existing `CONVERSATIONS` Durable Object namespace is reused with a `messenger:<conversationId>` ID prefix. This avoids introducing a new Durable Object migration.
- Official channel content is read from `messenger/official-channel.json` on the main repository branch. Users cannot publish to it.
- D1 schema migrations live in `migrations/messenger/`. The initial schema and follow-up tables have been provisioned in the Cloudflare D1 database.

## Implemented in this branch
- Standalone responsive PWA, separate icon, manifest and offline shell caching.
- Account-gated access through the existing Redlighte session.
- Username lookup against the existing `Redlighte-data` account repository.
- First-message requests, accept/decline/block/delete decisions and pending request messages.
- Private direct conversations, text messages, durable history, WebSocket fan-out and reconnect history sync.
- Groups, owner/admin roles, invitations, accept/decline, member list/removal and leaving a group.
- Official read-only channel feed from the main repository.
- Reply references, message search, edit/delete, pin/unpin, per-user archive and mute settings, read timestamps and idempotent client message sends.

## Not included in v1
- Image, video, audio or file attachments.
- Browser push notifications when the PWA is closed.
- End-to-end encryption. Transport security and server-side access control are implemented separately; do not describe the service as E2EE.
- A zero-latency or zero-downtime guarantee. Delivery is durable; realtime depends on network connectivity.

## Publishing the official channel
Update `messenger/official-channel.json` on the main branch with posts:
`{ "channel": { "id": "redlighte-official", "title": "کانال رسمی ردلایت" }, "posts": [{ "id": "unique-id", "body": "متن اطلاعیه", "publishedAt": 1795970000000 }] }`

## Release status
This branch is not production-ready until the latest Cloudflare build completes, the preview/live API smoke tests pass, and the pull request is reviewed and merged. The production worker must not be switched to this branch merely because the PWA shell loads.

## Validation
The Messenger-specific GitHub Actions workflow checks JavaScript syntax, PWA manifest metadata, shared-session integration, D1/DO bindings, and migration files on pull requests.
