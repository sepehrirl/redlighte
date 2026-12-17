# Data Governance

## 1. Purpose

This document records the data-handling boundaries that should guide development across the Redlighte ecosystem. It is not a complete legal privacy notice and does not replace the live product's user-facing disclosures.

## 2. Repository separation

The documented architecture separates:
- the public application repository, which contains application code and public assets;
- the private `redlighte-data` repository, which is accessed by server-side application logic for authenticated application data.

Credentials that grant access to private data must never be shipped to the browser or committed to the public repository.

## 3. Documented data categories

The README describes application data that may include:
- account records and authentication/session-related records;
- conversations and chat history;
- long-term memory entries;
- game and social-game state;
- device-input logs for authenticated accounts;
- Google-account mappings;
- Vault items, collections, tags, favorites, and trash state.

This list is based on repository documentation. Confirm actual stored fields and enabled collection behavior in the current Worker and private data repository before making user-facing claims.

## 4. Data minimization and access

- Collect only data required for a clearly defined product function.
- Keep account-specific data behind server-side authorization checks.
- Enforce per-user ownership boundaries on every read, update, restore, export, and delete operation.
- Do not expose private account data through public endpoints, public activity feeds, or client-side source files.
- Keep diagnostic logs free of credentials and unnecessary personal data.
- Restrict service credentials to the minimum repository and API permissions needed.

## 5. Memory and user control

The README documents memory features such as extraction, retrieval, manual creation/editing/deletion, clearing, and enable/disable controls. The exact behavior and user controls must be verified against the current implementation.

Memory should be relevant, limited, and handled separately from ordinary transient conversation context. Sensitive information should not be stored unless the product has a clear, disclosed, and appropriate basis for doing so.

Explicit Memory V2 records a hierarchical category, source/provenance, account/project/conversation scope, tags, relations, timestamps, optional expiry, and a bounded version history. Legacy v1–v4 records are normalized to v5 when read and written on the next update; their existing user-based file path is retained. Automatic updates that conflict with an existing fact are stored as pending review and excluded from model retrieval until the user accepts or rejects them. Archive/restore and merge operations are authenticated and scoped to the current session username. The existing memory panel exposes category selection, version history, and accept/reject controls for pending updates. The My Intelligence dashboard additionally exposes memory search, category/status filters, archive browsing and restore, edit, and delete controls. These controls are authenticated and scoped to the current session username.

## 6. Adaptive profile

The adaptive profile is distinct from explicit Memory 2.0 and per-chat continuity context.

- Each profile is stored under the authenticated account's immutable account ID in the private data repository; it is not keyed only by a changeable username.
- New accounts begin with an empty profile.
- The analyzer may record short-lived, non-sensitive observations, but communication patterns, interests, and knowledge signals are exposed to model context only after repetition across at least three distinct conversations.
- Interest and knowledge signals are retrieved only when they are relevant to the current request. A one-off mention of an app or topic must not be treated as proof that the user uses or prefers it.
- Do not infer or store sensitive personal attributes, credentials, contact details, exact location, device identifiers, or health, political, religious, sexual, racial, or ethnic information.
- The profile can be disabled or cleared through its authenticated API. The My Intelligence dashboard exposes these controls and explains that adaptive learning is separate from explicit memories. This engineering document is not a legal privacy notice; the public privacy notice should be reviewed before broad public rollout.
- Pending observations expire from the active profile after 180 days unless they are observed again.

## 7. Retention and deletion

Do not invent retention periods. Document a retention period only after confirming the implementation and product policy. Deletion workflows should define whether data is soft-deleted, recoverable, permanently deleted, or replicated in backups.

Before changing data schemas or deletion behavior, assess all affected products and migration/recovery requirements.

## 8. Public information

Redlighte Now is documented as exposing public project signals only. It must not reveal private user content, account records, chat content, memory, Vault items, credentials, or internal operational secrets.

## 9. Changes to data handling

Any new data category or collection behavior should have:
1. a documented product purpose;
2. a clear owner and access boundary;
3. a minimization assessment;
4. defined retention and deletion behavior;
5. authorization and security tests;
6. an update to this document and relevant user-facing disclosures where required.


## 10. Privacy baseline implemented on 2026-12-17

- Public privacy notices are published at `/privacy/` and `/fa/privacy/` (version `2026-12-17.3`).
- Password and Google account creation require a 15+ self-attestation and a privacy-notice acknowledgement. The account stores the notice version and acknowledgement timestamp; it does not store a date of birth.
- Google OAuth may still sign in an already-linked account without repeating signup acknowledgements. A new Google identity cannot create an account unless the signup confirmations were included in the signed OAuth state.
- Per-user device-input logging was removed from signup, login and authenticated session checks. Username changes no longer copy legacy `device-input/` records to a new username. Existing records are not automatically deleted by these changes and still need a separate retention/deletion review.
- Authenticated users can submit a deletion request. The request is stored in the Messenger D1 database in the account-scoped `privacy_deletion_requests` table with a pending status, outside Git commit history. This is a request-intake workflow, not an automatic deletion engine. The operational checklist is in `ACCOUNT_DELETION_RUNBOOK.md`; Git history, backups and provider-held copies have separate limitations. Apply migration `0008_privacy_deletion_requests.sql` before enabling the endpoint.
- The signup privacy checkbox is an acknowledgement of the notice, not a blanket consent or a substitute for documenting the lawful basis of each processing activity.
- The 15+ age gate is self-declared and is not independent age verification. A verified parental-consent workflow is not implemented; under-15 signup is therefore blocked.
- Before claiming full legal compliance, the operator must confirm the formal legal entity, jurisdiction, contact details, lawful bases, subprocessors/contracts, international transfer safeguards, retention schedule and the deletion procedure for all connected stores.


## 11. Third-party integration inventory (source review, 2026-12-17)

This inventory records integrations found in the reviewed application source. It is not a packet-level production traffic audit and does not verify provider-side retention, contractual roles, data residency, or every browser cookie.

| Provider / integration | Trigger and direction | Data visible to provider based on implementation |
| --- | --- | --- |
| Cloudflare Workers / platform storage | Every hosted request; server-side D1, Durable Objects and platform services | Connection and request/security metadata. Product records are stored in Cloudflare-managed resources. |
| Cloudflare Workers AI | Chat, image intent routing, image generation, speech transcription, and Articles generation; Worker-to-platform | Chat messages and model context supplied by the Worker; audio bytes for transcription; image prompts; and news source text used for article drafting. |
| GitHub API / private `redlighte-data` repository | Authenticated account and feature operations; Worker-to-GitHub server-side | Account records and feature data written/read by the Worker, including profile, settings, conversations, memory/profile records, Google mappings and feature-specific data. |
| Google OAuth / OpenID | Only when a user chooses Google sign-in or account linking | Google receives the OAuth request and redirect flow. Redlighte receives Google subject ID, email, email verification status, and name/profile image when present. |
| Google Fonts | Browser loads `ecosystem-font.css` on applicable pages | Browser request for font stylesheet/font files; ordinary connection metadata such as IP and request headers. |
| Google STUN | Browser uses WebRTC Live Share in Room | ICE connectivity checks and network-address information needed to establish peer connectivity. |
| Cloudflare STUN | Browser uses WebRTC Live Share in Room | ICE connectivity checks and network-address information needed to establish peer connectivity. |
| YouTube | A YouTube URL is loaded in Room | Browser request for embedded video and subsequent video interaction; provider may use its own cookies/storage. |
| External Room websites/media | A Room participant loads an external URL | Browser connects directly to the selected host, which may receive IP/request metadata and apply its own cookies/storage. |
| News publishers | Scheduled Worker fetches RSS feeds and selected article pages | Publisher sees server-side Worker request metadata. Feed/article text is retrieved server-side and may be sent to Cloudflare Workers AI for drafting; the feed-fetch operation does not directly send the visitor's browser IP. |

### Identified news sources

The current Articles autopublisher source defines feeds for The Verge, Ars Technica, TechCrunch, WIRED, Engadget, MIT Technology Review, OpenAI News, Google AI, Hugging Face and Apple Newsroom. The Worker also fetches selected article pages from those source hosts.

### Important boundaries and open verification

- Voice recording is captured in the browser, uploaded to Redlighte's same-origin transcription endpoint, then processed through Cloudflare Workers AI; the source reviewed does not show a direct browser-to-third-party speech API call.
- Chat prompts, supplied conversation messages and the context assembled by the Worker may be sent to Cloudflare Workers AI. The exact context depends on the enabled features and request.
- Google Fonts, STUN and YouTube are browser-side connections; their providers may receive browser/network metadata. Their cookie/storage behavior requires runtime browser testing and provider documentation.
- Room can load external website URLs in an iframe and external media URLs in a media element. Those hosts are not controlled by Redlighte.
- No Redlighte analytics or advertising SDK/cookie was identified in the reviewed files. This is not proof that no third-party analytics request exists in production; verify with browser network capture.
- Confirm provider terms, data processing agreements, region, retention, transfer safeguards and exact platform logging settings with the service operator before making legal compliance claims.


## 12. Audit and deletion operations

- The source-level third-party inventory is maintained in `THIRD_PARTY_AUDIT.md`. It does not claim packet-level network verification or provider-contract review.
- Account deletion requests are currently intake-only and require the manual procedure in `ACCOUNT_DELETION_RUNBOOK.md`. Do not mark a request complete until active application stores and cross-user references have been verified.
- Deleting current GitHub data-repository files does not purge prior commits. A history rewrite is a separate, disruptive operation and must be planned and approved independently.
