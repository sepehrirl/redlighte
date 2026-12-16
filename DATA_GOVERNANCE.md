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

- Public privacy notices are published at `/privacy/` and `/fa/privacy/` (version `2026-12-17`).
- Password and Google account creation require a 15+ self-attestation and a privacy-notice acknowledgement. The account stores the notice version and acknowledgement timestamp; it does not store a date of birth.
- Google OAuth may still sign in an already-linked account without repeating signup acknowledgements. A new Google identity cannot create an account unless the signup confirmations were included in the signed OAuth state.
- Per-user device-input logging was removed from signup, login and authenticated session checks. Existing `device-input/` records are not automatically deleted by this change and need a separate retention/deletion review.
- Authenticated users can submit a deletion request. The request is stored in the Messenger D1 database in the account-scoped `privacy_deletion_requests` table with a pending status, outside Git commit history. This is a request-intake workflow, not an automatic deletion engine; cross-product records, backups and external mappings still require an audited deletion procedure. Apply migration `0008_privacy_deletion_requests.sql` before enabling the endpoint.
- The signup privacy checkbox is an acknowledgement of the notice, not a blanket consent or a substitute for documenting the lawful basis of each processing activity.
- The 15+ age gate is self-declared and is not independent age verification. A verified parental-consent workflow is not implemented; under-15 signup is therefore blocked.
- Before claiming full legal compliance, the operator must confirm the formal legal entity, jurisdiction, contact details, lawful bases, subprocessors/contracts, international transfer safeguards, retention schedule and the deletion procedure for all connected stores.
