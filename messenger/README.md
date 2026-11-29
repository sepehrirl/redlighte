# Redlighte Messenger

Independent installable PWA under `/messenger/`.

## Current implementation stage
- Standalone responsive Persian-first shell and distinct icon.
- PWA manifest and service-worker shell caching.
- Uses the existing Redlighte session endpoint `GET /api/auth/me`; no separate account store or password handling.
- API client is prepared for `/api/messenger/*`, but those endpoints are not implemented yet. Messaging, groups, requests, and real-time delivery are therefore not operational in this commit.

## Required next engineering task
Implement authenticated Messenger API and durable storage/real-time delivery in the Cloudflare Worker. Verify the existing signed `redlighte_session` cookie using the same HMAC contract as `worker/index-core.js`, without exposing `GITHUB_TOKEN` to the browser. Provision and bind the required Cloudflare storage resources before enabling production routes.

## Scope boundary
Do not modify existing account signup/login or unrelated Redlighte products. User-created channels and media attachments are out of v1 scope. The only channel is the centrally managed official Redlighte channel.
