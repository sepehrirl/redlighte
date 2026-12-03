# Articles Rebuild — Content Audit

**Branch:** `articles/rebuild-v2`  
**Scope:** `/articles/` only  
**Audit basis:** repository tree and the four existing editorial registries on `main`.

## Inventory

- 91 existing article detail pages were found under `articles/<slug>/index.html`.
- 37 pages were already present in the four feed registries.
- 54 existing pages were not registered in those feeds.
- The 54 missing pages have now been added to six archive registry files. Their metadata is extracted from each original page's heading, description metadata and Article JSON-LD where available.
- Three new evergreen articles have been authored and added to the main registry.
- Expected unified feed inventory: 94 entries (37 existing + 54 archived + 3 new), with slug-based de-duplication at runtime.

## Preservation rules applied

1. Existing article detail files are not deleted or renamed.
2. Existing canonical URLs and slugs are preserved.
3. Existing article body copy is not overwritten by the archive-indexing step.
4. Existing engagement data remains in the current Articles D1 implementation and existing API.
5. The six archive registries fill feed-discovery gaps; they do not replace the four editorial source registries.

## New editorial content

- `local-ai-guide` — local AI execution, trade-offs and practical selection criteria.
- `digital-security-basics` — password hygiene, multi-factor authentication and phishing awareness.
- `verify-tech-news` — checking primary sources, dates, evidence and claim certainty.

## Rebuild implementation

- New magazine-style home page and responsive visual system.
- Feed loader now uses `Promise.allSettled`, so a single unavailable registry no longer blanks the entire feed.
- Feed normalization validates slugs, de-duplicates entries and sorts by publication date.
- Article pages receive a shared reading shell from the Articles-only Worker route: reading progress, consistent navigation, responsive reading column and generated table of contents.
- Existing like/comment endpoints and personal-library APIs are retained.
- PWA cache advanced to v7 and includes the new reading-shell assets.

## Remaining verification before release

- Run repository CI and the new Articles regression suite.
- Inspect the actual rendered homepage and at least one existing and one new article in a browser.
- Confirm all 94 feed entries resolve to a live article path.
- Confirm D1 like/comment/bookmark/history flows with a signed test account.
- Only publish after those checks pass.
