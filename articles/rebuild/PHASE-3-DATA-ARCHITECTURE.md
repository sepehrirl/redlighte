# Phase 3 — Personal library and engagement data architecture

**Date:** 2026-12-04  
**Status:** design draft only; no database or production resources created  
**Scope:** Redlighte Articles only

## 1. Existing contracts that must remain compatible

The current Articles frontend uses the shared Redlighte login session. The Worker validates the existing `redlighte_session` cookie; the Articles rebuild must reuse that session and must not introduce a second account system or rewrite authentication.

The current engagement route is:

- `GET /api/articles/engagement?slug=<slug>`
- `POST /api/articles/engagement`

Observed GET response shape:

```json
{
  "likes": 0,
  "liked": false,
  "comments": []
}
```

Observed POST actions:
- `like` / `unlike`: return `ok`, total `likes`, and the current user's `liked` state.
- `comment`: return `ok` and the latest `comments` array.
- Unauthenticated writes return HTTP 401.
- Comment text is limited to 1,000 characters.
- The response is marked `Cache-Control: no-store`.

The current storage is one JSON file per slug in `amirsepehr2020/redlighte-data/articles/{slug}.json`. A write replaces the complete file through the GitHub Contents API. Concurrent writes can conflict, so migration must include backup, idempotency, and reconciliation rather than a blind copy.

## 2. Proposed storage boundary

Use a dedicated Articles D1 database, separate from the existing Messenger database.

- Proposed binding name: `ARTICLES_DB`
- Proposed database name: `redlighte-articles`
- Proposed migration directory: `migrations/articles`

These names are proposals only. No D1 database, binding, migration directory, or Cloudflare resource has been created. The existing `MESSENGER_DB` must remain unchanged.

Article body HTML remains in the existing repository as editorial source. D1 stores queryable metadata and user-generated data. The feed registries remain the current source until an explicit metadata-source-of-truth decision is made.

## 3. Initial relational model

| Table | Purpose | Important constraints |
|---|---|---|
| `articles` | Searchable metadata index | `slug` primary key; unique canonical path; published status and dates |
| `article_tags` | Article-to-tag mapping | Unique pair `(article_slug, tag)` |
| `article_likes` | One like per user per article | Unique pair `(article_slug, user_id)` |
| `article_comments` | User comments | UUID primary key; 1,000-character limit; article/user indexes |
| `article_bookmarks` | Saved articles | Unique pair `(user_id, article_slug)` |
| `article_reading_history` | Recent reading and progress | Unique pair `(user_id, article_slug)`; last-opened index |
| `article_user_preferences` | Followed topics and reading preferences | One row per `user_id`; validated JSON fields |

The initial migration should not add author management, collections, notifications, or recommendation scoring until the core library and engagement behavior is stable.

### Data ownership

- Article metadata: repository feed registry until a future sync/source-of-truth decision.
- Article HTML: repository files; no HTML body copy in D1 in the first phase.
- User identity: existing Redlighte session only.
- Likes/comments/bookmarks/history/preferences: dedicated Articles D1 after migration approval.
- Existing GitHub JSON engagement records: retained as read-only backup until reconciliation and rollback windows expire.

## 4. Additive API contract

All new endpoints are additive. The current engagement route and its response shape remain available through a compatibility adapter until the new frontend has been verified.

### Feed and article discovery

- `GET /api/articles/feed?pageSize=20&cursor=<opaque>&category=<slug>`
- `GET /api/articles/search?q=<query>&pageSize=20&cursor=<opaque>`
- `GET /api/articles/:slug`

List responses use one stable envelope:

```json
{
  "data": [],
  "pagination": {
    "nextCursor": null,
    "hasMore": false
  }
}
```

The server validates page size, category, cursor, and slug at the boundary. It only returns published records. No client-supplied SQL fragments or unvalidated sort expressions are accepted.

### Personal library

- `GET /api/articles/me/bookmarks`
- `POST /api/articles/:slug/bookmark`
- `DELETE /api/articles/:slug/bookmark`
- `GET /api/articles/me/history`
- `POST /api/articles/:slug/progress`
- `GET /api/articles/me/preferences`
- `PATCH /api/articles/me/preferences`

Every personal endpoint requires the existing Redlighte session. The server derives `user_id` from the verified session; it never trusts a user ID supplied in the request body.

### Engagement compatibility

Keep `/api/articles/engagement` as the public compatibility surface during migration. Internally, the handler can be adapted to D1 while preserving:
- the existing request action names;
- the existing GET and POST response fields;
- current authentication behavior;
- the 1,000-character comment limit;
- `Cache-Control: no-store`.

Any future versioned response change requires a separate deprecation plan.

## 5. Migration and rollback sequence

1. **Backup first:** export every existing per-slug JSON record from the external data repository, record the exact slug set, byte sizes, and SHA-256 checksums, and keep an immutable backup.
2. **Provision separately:** create the dedicated Articles D1 database and binding only after explicit approval.
3. **Import idempotently:** import likes/comments with stable IDs and unique constraints; repeated imports must not duplicate records.
4. **Reconcile:** compare per-article likes/comments counts and comment IDs against the backup. Investigate every mismatch.
5. **Compatibility adapter:** route the existing engagement endpoint to D1 while preserving its observable contract.
6. **Verify:** test logged-out reads, authenticated likes, unlike, comments, duplicate requests, concurrent writes, pagination, and malformed input.
7. **Switch frontend:** enable bookmarks/history/preferences only after the backend passes tests.
8. **Rollback window:** retain the immutable JSON backup and a documented read-only fallback until the user explicitly accepts the migration.

Do not delete or mutate the old JSON files as part of the import. Do not enable dual writes without a defined conflict-resolution rule.

## 6. Required tests before enabling personal library

- Session identity is derived only from the verified Redlighte cookie.
- A user cannot read, change, or delete another user's bookmarks, history, or preferences.
- Duplicate like/bookmark writes are idempotent under unique constraints.
- Concurrent likes/comments do not overwrite unrelated records.
- Comment text is validated and escaped at render time.
- Pagination is stable when new articles arrive.
- The legacy engagement response contract remains unchanged.
- Existing article URLs and SEO validation continue to pass.
- Messenger tests and database bindings remain unchanged.

## 7. Approval gate

The next implementation step that changes Cloudflare resources is provisioning the dedicated Articles D1 database and adding its binding/migration. This document does not authorize that resource creation. The code and data migration should begin only after the user explicitly approves the D1 resource and the migration of engagement records.
