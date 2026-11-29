# Redlighte Messenger

Independent installable PWA under `/messenger/`.

## Current implementation stage
- Standalone responsive Persian-first shell and distinct icon.
- PWA manifest and service-worker shell caching.
- Uses the existing Redlighte session endpoint `GET /api/auth/me`; no separate account store or password handling.
- API client is prepared for `/api/messenger/*`, but those endpoints are not implemented yet. Messaging, groups, requests, and real-time delivery are therefore not operational in this commit.

## Required next engineering task
Implement authenticated Messenger API and durable storage/real-time delivery in the Cloudflare Worker. The API reuses the existing `/api/auth/me` verifier and the existing `CONVERSATIONS` Durable Object namespace for per-conversation WebSocket fan-out; D1 is bound as `MESSENGER_DB`. The D1 schema has been provisioned and applied.

## Scope boundary
Do not modify existing account signup/login or unrelated Redlighte products. User-created channels and media attachments are out of v1 scope. The only channel is the centrally managed official Redlighte channel.
