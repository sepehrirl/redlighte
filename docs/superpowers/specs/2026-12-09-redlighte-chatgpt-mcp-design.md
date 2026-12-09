# Redlighte ChatGPT MCP Integration — Design

**Date:** 2026-12-09  
**Status:** Design draft — awaiting approval  
**Target:** Redlighte Cloudflare Worker and a private ChatGPT plugin package

## 1. Intent

Allow a Redlighte user to connect their existing account to ChatGPT and deliberately use Redlighte capabilities from a ChatGPT conversation. ChatGPT remains the host assistant; Redlighte AI remains an independent model/service invoked through the integration.

The integration must preserve Redlighte's current identity, account data, chat continuity, and Memory 2.0 implementation. It must not ask users to paste passwords, cookies, API keys, or other credentials into chat.

## 2. Goals

- Connect a user's Redlighte account through a first-party Redlighte authorization and consent screen.
- Expose a small, documented set of MCP tools over Streamable HTTP.
- Let a user send a prompt to Redlighte AI and continue an identified Redlighte conversation.
- Read account profile and settings; read and update supported settings.
- List saved conversation metadata and read a conversation's existing continuity context when available.
- Read, add, and delete personal Memory entries only when the user explicitly requests those actions.
- Enforce per-user authorization on every tool call and keep tokens/secrets server-side.
- Keep the existing web login/session system working unchanged.

## 3. Non-goals for the first release

- Replacing ChatGPT's own model with Redlighte's model.
- Exposing private repository credentials, account passwords, browser cookies, or raw session tokens to ChatGPT.
- Giving one user access to another user's account, chats, or Memory.
- Exposing Room, Messenger, Vault, or administrative operations in the initial release.
- Public plugin-directory submission or public distribution as part of the initial private package.
- Mutating or deleting chats without a separate explicit user instruction.

## 4. Existing implementation discovered

- worker/index.js is the Cloudflare Worker entry point and routes /api/chat through the core Worker.
- worker/index-core.js contains the current account authentication, profile/settings, chat, and Memory API handlers. It exports readSession, which verifies the existing signed Redlighte session.
- /api/account/data returns the authenticated user's profile, settings, and saved chat metadata. Saved chat records currently expose metadata such as title/name and created/updated timestamps.
- /api/chat requires an authenticated Redlighte session and accepts a stable conversation_id.
- CONVERSATIONS Durable Objects store per-account, per-conversation continuity summaries and recent messages. The namespace key is based on immutable account ID plus conversation ID.
- Memory 2.0 is stored in the private data repository under the user's account path and is accessed through worker/memory.js and worker/memory-store.js.
- wrangler.jsonc already defines the Worker, AI binding, CONVERSATIONS Durable Object, and MESSENGER_DB; it does not currently define a dedicated OAuth database or MCP route.

## 5. Approaches considered

1. **MCP adapter inside the existing Cloudflare Worker (selected).** Reuses the current account verifier, chat service, Memory modules, deployment, and domain. Adds a dedicated OAuth authorization layer and Streamable HTTP endpoint. This minimizes duplicated business logic and keeps account data server-side.
2. **Separate MCP Worker/service.** Offers stronger deployment isolation, but requires a second service, secure service-to-service identity, duplicated integration plumbing, and additional operational work.
3. **Directly expose the existing browser APIs.** Rejected because the current endpoints rely on the browser's Redlighte session cookie and are not an OAuth-protected MCP interface. It would create fragile credential handling and an unsuitable boundary for ChatGPT.

## 6. Proposed architecture

- **MCP endpoint:** https://redlighte.ir/mcp using Streamable HTTP, with the OAuth resource identifier https://redlighte.ir.
- **OAuth:** OAuth 2.1 Authorization Code with PKCE (S256), short-lived authorization codes, short-lived access tokens, rotating refresh tokens, exact redirect URI validation, and explicit consent. Support the MCP client's compatible client-registration mode; do not hardcode a ChatGPT client secret into the package.
- **Authorization UI:** a Redlighte-hosted consent page. The user first signs into Redlighte using the existing session, reviews the requested scopes, and approves or rejects the connection.
- **OAuth storage:** a dedicated D1 database (redlighte-oauth) with a Worker binding such as OAUTH_DB. Store only hashes of bearer tokens and authorization codes. Keep client registrations, grants, expiry, revocation, and refresh-token rotation state in this database.
- **Identity bridge:** during authorization, verify the existing Redlighte session using readSession; bind the grant to immutable account ID and the account username at authorization time. On every MCP call, verify that the account still maps to that immutable ID before using account-scoped services.
- **Service adapter:** call existing Worker service functions/modules internally. Do not make public HTTP requests back into the same Worker and do not duplicate password or Memory logic.
- **Security:** validate bearer tokens, scopes, origin/redirect data, request size, JSON-RPC method, and tool arguments. Apply rate limits. Return only the minimum fields needed for each tool. Never log access tokens, refresh tokens, authorization codes, or private Memory contents.

## 7. Initial MCP tools

- redlighte_chat: send a prompt to Redlighte AI; optionally continue a supplied conversation_id; return the answer and conversation ID.
- get_profile: return the connected user's public account profile fields.
- get_settings: read supported account appearance/settings fields.
- update_settings: update only an allowlist of supported settings; reject unknown keys.
- list_chats: return saved chat metadata for the connected user.
- get_chat: retrieve continuity data for a chat only after verifying that its Durable Object key is scoped to the connected immutable account ID.
- list_memory: return the user's active Memory entries with sensitive fields excluded.
- add_memory: add a user-requested Memory entry through the existing Memory 2.0 storage functions.
- delete_memory: delete a specified Memory entry only when explicitly requested.

Destructive actions must be described clearly and require explicit user intent. No bulk memory deletion or account deletion tool is included.

## 8. Implementation boundaries and constraints

- Existing browser login and account APIs remain backward-compatible.
- OAuth authorization is independent from the Redlighte browser cookie after the grant is issued.
- The MCP server never accepts a username/password pair as a tool argument.
- A missing or stale account mapping invalidates the grant and requires reauthorization; it must not fall back to a different username or account.
- The initial plugin package is private. A private package save does not itself deploy the Worker or make the plugin publicly discoverable.
- Production deployment requires provisioning the D1 database, adding its binding, setting any required secrets, applying migrations, and verifying the Worker route. These steps must be checked explicitly before release.

## 9. Acceptance criteria

- OAuth authorization succeeds only for a valid Redlighte session and a valid PKCE challenge.
- Reject invalid redirect URIs, state, PKCE verifier, expired/reused authorization codes, invalid/revoked/expired tokens, and insufficient scopes.
- Refresh-token rotation invalidates the prior refresh token.
- Every tool is account-scoped and cannot access another user's records when identifiers are guessed or substituted.
- redlighte_chat calls the existing Redlighte AI flow and preserves conversation continuity.
- Profile, settings, chat metadata/context, and Memory tools return only the documented fields.
- Existing web authentication and chat tests remain green.
- MCP protocol discovery and tool calls pass integration tests.
- No credentials or bearer tokens appear in logs, source control, package files, or tool outputs.

## 10. Rollout

1. Add and test the OAuth schema and authorization/token endpoints.
2. Add MCP Streamable HTTP transport and the initial read-only tools.
3. Add chat and explicitly requested Memory mutations.
4. Build and validate the private plugin package against the verified MCP endpoint.
5. Deploy only after D1 binding, secrets, OAuth discovery, and end-to-end account isolation are verified.
