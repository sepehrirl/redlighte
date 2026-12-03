# Articles migration inventory

- Repository: `sepehrirl/redlighte`
- Branch: `main`
- Snapshot commit: `a74e1edf714a25a45071687029d7ea2674517c41`
- Inventory generated: 2026-12-04
- Article detail directories: **90**
- Feed registry records: **37**
- Exact slug matches: **37**
- Pages absent from the four feed registries: **53**
- Registry records without a corresponding detail page: **0**
- Duplicate registry slugs: **0**

## Safety rule

`not_in_feed` means only that a page slug is absent from the four feed JSON files. It does **not** mean the article is obsolete, unpublished, duplicated, or safe to delete. Preserve all 90 paths and content until HTML metadata, body, canonical URL, category, date, and engagement data have been inspected.

## Next audit pass

1. Inspect the 53 unmatched HTML files and record title, description, canonical URL, publication date, category, and content validity.
2. Check registered pages against their HTML metadata; do not assume JSON metadata is always correct.
3. Reconcile category landing paths with `articles/data/categories.json`. The current category landing paths include `tech-news`, while the category registry's fifth category is `game`.
4. Inspect the current engagement endpoint and each legacy `articles/{slug}.json` record in `redlighte-data`; back up before any import.
5. Produce a reviewed migration decision for every page before building import scripts.

## Scope

This branch adds only a migration inventory under `articles/rebuild/`. No article pages, feed files, Worker routes, authentication code, Messenger files, or data repository files have been modified.
