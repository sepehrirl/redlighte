# Articles D1 Migration Report

**Date:** 2026-12-04  
**Status:** D1 provisioned and schema applied; Worker change remains in an unmerged draft PR  
**Scope:** Redlighte Articles only

## 1. Dedicated database

- Name: `redlighte-articles`
- UUID: `914b273d-6e99-4b41-988a-40c0f3e56f87`
- Jurisdiction: `eu`
- Creation region: `EEUR`
- Read replication: disabled
- Worker binding in this branch: `ARTICLES_DB`
- Migration directory: `migrations/articles`

The existing `MESSENGER_DB` binding and database were not changed.

## 2. Schema applied

The initial migration creates seven application tables:

1. `articles`
2. `article_tags`
3. `article_likes`
4. `article_comments`
5. `article_bookmarks`
6. `article_reading_history`
7. `article_user_preferences`

The likes table has a unique key on `(article_slug, user_id)`, so repeated likes are idempotent. Comments have a database-level 1,000-character constraint. Personal-library tables are isolated by the verified Redlighte user ID.

Engagement and library tables intentionally do not require a foreign key to the `articles` metadata table: existing detail pages that are not in the current four feed registries must remain usable.

## 3. Initial metadata seed

The four current feed registries on `sepehrirl/redlighte` were imported into the D1 metadata index:

| Data | Rows |
|---|---:|
| Published article metadata | 37 |
| Article tags | 142 |
| Likes | 0 |
| Comments | 0 |
| Bookmarks | 0 |
| Reading history | 0 |
| User preferences | 0 |

The original four JSON feed registries remain unchanged and remain the editorial source of truth for now. D1 contains a searchable metadata snapshot; a future sync/source-of-truth decision is still required.

## 4. Legacy engagement inventory and backup

The previous Worker source referred to `amirsepehr2020/redlighte-data`. GitHub resolved that repository to its current owner, `sepehrirl/redlighte-data`.

The following were inspected:

- Default branch `main`, snapshot `e37227bb37bbc23cb0473ffe1c52226983b439a3`
- Branch `agent/simple-account-reset`
- Repository history for the `articles/` path

No `articles/` JSON files were present on either inspected branch, and no commits were found for that path. Therefore no legacy likes or comments were available to import. The resulting engagement import count is zero; no existing comments or likes were deleted or overwritten.

A pre-migration inventory manifest was committed to the private data repository on branch `backups/articles-engagement-2026-12-04` (commit `e82987a9949fe4e1dce0fd40abb26837f1336a52`). It records the zero-file inventory and does not contain user-generated content.

## 5. Runtime compatibility

The Worker branch changes only `worker/article-engagement.js` and the Articles D1 binding:

- The existing `/api/articles/engagement` route is unchanged.
- The existing signed `redlighte_session` cookie remains the identity source.
- GET keeps the `likes`, `liked`, and `comments` response fields.
- Like/unlike remain idempotent and only affect the authenticated user.
- Comments remain limited to 1,000 characters and the latest 100 are returned in chronological order.
- The GitHub JSON path remains a compatibility fallback only when `ARTICLES_DB` is not bound.
- The fallback repository constant now uses the current GitHub owner.

## 6. Verification performed

- Articles engagement test suite passed in GitHub Actions on commit `05525c8cf92136cd1e9d7c784e4a13f1ad01f125`.
- On the final branch commit `9c07895d6ad5923010e25c849fbbf7b6db3c1517`, Worker Validation, Messenger Validation, and SEO Validation all completed successfully. Worker checks included syntax, Memory tests, Articles D1 tests, cross-service UI regressions, Articles D1 binding/schema validation, and Durable Object binding validation.
- A real D1 API smoke test successfully inserted, read, and deleted a temporary like and comment.
- Temporary smoke-test rows were deleted.
- D1 row counts were checked after the seed.

## 7. Release boundary

This branch is not merged and the Worker has not been deployed. The database and schema exist in the Cloudflare account, but production traffic continues to use the currently deployed Worker until the PR is reviewed, merged, and deployed through the existing release path.

The SQL migration file is committed and idempotent. The Wrangler migration ledger has not been reconciled through a Wrangler migration command in this session; confirm migration tracking in the release procedure before relying on future automated migration runs.
