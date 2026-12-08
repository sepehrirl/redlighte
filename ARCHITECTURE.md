# Redlighte Architecture

## 1. Scope

This document describes the architecture documented for the Redlighte repository. It is a high-level map, not a substitute for inspecting the current Worker source, Cloudflare dashboard, bindings, or deployment configuration before making infrastructure changes.

## 2. System overview

Redlighte combines a lightweight web frontend with server-side Cloudflare Workers services.

```text
Browser / PWA
  |
  | same-origin requests
  v
Cloudflare Worker (worker/index.js)
  |-- Core AI, account, auth, chat
  |-- Memory services
  |-- Per-chat continuity context
  |-- Game API
  |-- Room and live-share services
  |-- Vault API
  |-- Pulse services
  |
  +--> Cloudflare Workers AI (GLM-4.7 Flash for chat and chat summaries)
  |
  +--> Private application-data repository (account data and personal Memory)
  |
  +--> Durable Objects (per-chat continuity + real-time rooms/presence)
```

Static assets are served through the configured Cloudflare assets integration. The Worker routes API requests and invokes the relevant service modules.

## 3. Frontend

The repository is documented as a lightweight HTML, CSS, and JavaScript application rather than a conventional frontend framework build. Product areas include the main AI experience, Articles, Agents, Game, Now, Room, Vault, account/settings interfaces, and PWA support.

The browser should call same-origin application endpoints. Secrets and privileged data-store credentials must remain server-side.

## 4. Worker services

The documented Worker entry point is `worker/index.js`. Supporting modules include:

- `index-core.js`: core AI, account, authentication, and chat behavior.
- `conversation-context.js`: per-chat continuity summaries and Durable Object storage.
- `google-auth.js`: Google authentication integration.
- `memory.js` and `memory-store.js`: the unified Memory 2.0 extraction, storage, and retrieval pipeline. The duplicate extractor from the retired `memory-core.js` file has been removed; `memory-store.js` now contains only storage and retrieval primitives.
- `adaptive-profile.js`: a separate, account-ID-scoped adaptive profile for repeated communication patterns, established interests, and broad non-sensitive knowledge signals. It is not merged into explicit Memory 2.0 or per-chat continuity.
- `game-api.js`: game and social-game API.
- `room.js`: room services and Durable Objects.
- `live-share.js`: live-sharing functionality.
- `vault.js`: Vault API.
- `pulse.js` and `pulse-auth.js`: Pulse-related services.

Module names and responsibilities should be rechecked against source before refactoring.

## 5. AI request flow

The authenticated main client sends chat requests to the same-origin `/api/chat` endpoint with a stable `conversation_id`. The Worker rejects unauthenticated chat requests and scopes each conversation Durable Object by the immutable account ID plus conversation ID.

Each chat has its own rolling continuity summary and recent message window. The Worker summarizes older messages as the conversation grows, then supplies that summary alongside recent messages to Cloudflare Workers AI (`@cf/zai-org/glm-4.7-flash`). The Durable Object retains the summary, message count, and recent transcript so context can be recovered across sessions and devices.

Account-wide personal Memory 2.0 remains separate and may be added to the system context independently; it must never replace or merge chat-specific context. The adaptive profile is a third, separate layer stored under an immutable account ID. It aggregates only repeated signals across distinct conversations, and interest/knowledge context is injected only when relevant to the current request. Legacy v1–v4 records are normalized into the v5 schema without discarding existing user memories. Memory V2 adds hierarchical categories, provenance and scope metadata, tags/relations, bounded version history, search/filter, archive/restore, merge, and conflict review. Automatic conflicting updates are kept pending until a user resolves them. Extraction uses the active GLM-4.7 Flash model, validates an exact quote from the latest user message, and retains deterministic extraction for explicit statements. Retrieval requires lexical relevance before importance or recency can influence ranking, with Persian-to-English key expansion for legacy records. Pulse reference data is injected separately and is not stored as a conversation turn. Deleting a chat also deletes its Durable Object context through the authenticated context endpoint.

## 6. Identity, sessions, and data

The repository README describes custom session-based authentication, password hashing with PBKDF2/SHA-256, HMAC-SHA-256 session signing, and secure cookie attributes. Treat these as documented implementation claims, not an independent security audit.

The public application repository is separate from the private `redlighte-data` repository. The Worker accesses private data server-side. Never place repository tokens, signing keys, OAuth secrets, or other credentials in browser code or public documentation.

## 7. Real-time services

Room functionality uses Cloudflare Durable Objects and WebSockets for room state, presence, indexing, and live sharing. Chat continuity uses a separate `CONVERSATIONS` Durable Object binding and the `v4-conversation-context` migration. Keep the namespaces and data models isolated. Verify all Durable Object bindings, migrations, and class names in `wrangler.jsonc` and Worker source before deployment.

## 8. Configuration and deployment

The README documents `wrangler.jsonc` as the Cloudflare Worker configuration, with an AI binding, static asset binding, API-first routing, and Durable Objects. The exact production configuration may differ.

Before deployment, verify:
- the target account and Worker environment;
- all required bindings and Durable Object migrations;
- required secrets and environment variables;
- route and custom-domain configuration;
- compatibility date and runtime support;
- data-repository permissions;
- rollback/recovery path.

## 9. Architecture change rules

- Keep changes scoped to the requested product or service.
- Preserve API contracts unless a breaking change is explicitly approved.
- Update this document when a confirmed architectural boundary changes.
- Do not document secrets, private identifiers, or sensitive user data.
- Validate behavior in a non-production environment when available.

## 10. Centralized ecosystem appearance

Account appearance preferences are stored in the authenticated user's existing account record under `settings`. The canonical accent selection is `settings.accentPreset`; `settings.accent` remains a resolved hexadecimal fallback for older clients. The existing `settings.theme` value is shared as well.

The Worker injects the shared `/ecosystem-theme.js` runtime into successful HTML responses, including the main AI experience and product routes served through the same Worker. Theme change events are one-way: the runtime applies externally dispatched preference updates without re-emitting them, preventing recursive event dispatch. The runtime reads preferences through the existing authenticated same-origin `GET /api/account/data` endpoint, applies the shared CSS tokens (`--red`, `--red2`, `--redSoft`, and `--accent*`), and caches only a display copy locally. The private account record remains the source of truth; no private repository credential is exposed to the browser.

The Account Center and the main AI Appearance panel both edit the same account-level preference; the AI panel writes to the existing account API rather than maintaining a separate local accent. Messenger no longer stores a product-specific accent and links users to the Account Center. The main AI, Articles, Room, Game, Agents, Now, Vault, and Messenger consume shared accent tokens for their principal controls, glows, and highlights; selected brand images use a hue-based accent filter, with adaptive monochrome handling. Product-specific gameplay-state colors and unrecognized or separately embedded assets remain product-owned and require visual QA before claiming every colored element is dynamically themed.
