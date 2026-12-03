# Content reconciliation — review findings

**Snapshot:** `main` at `a74e1edf714a25a45071687029d7ea2674517c41`  
**Audit date:** 2026-12-04  
**Scope:** Read-only inspection of legacy Articles content and engagement implementation.

## 1. Reconciliation status

- 90 article detail paths exist.
- 37 records exist across the four feed JSON files.
- All 37 registry slugs match an existing detail path.
- 53 detail pages are absent from those registries.
- No duplicate slugs were found across the four registries.
- The 53 unregistered pages were fetched and their HTML title, H1, meta description, canonical URL, and HTML byte length were inspected.
- The canonical URLs inspected follow the matching `/articles/{slug}/` path. No canonical mismatch was identified in this pass.

**Interpretation:** the 53 pages are legacy content outside the current feed registry. They must be preserved while their editorial status is reviewed.

## 2. Findings requiring editorial decisions

### 2.1 Category landing page mismatch

The category registry defines `ai`, `technology`, `tutorials`, `redlighte`, and `game`.

The repository has category/landing paths `ai`, `technology`, `tutorials`, `redlighte`, and `tech-news`.

The `tech-news` page is currently a placeholder whose visible copy says that no news has been published. It is not represented in `categories.json`, while `game` is represented there but has no corresponding category landing path in the five-path set.

**Safe proposal:** keep `/articles/tech-news/` working as a legacy URL for now. Decide later whether it becomes an alias to `technology`, a dedicated news landing page, or a redirect. Do not remove or redirect it during the audit.

### 2.2 Possible duplicate Rockstar coverage

Two pages cover the same reported dispute involving 31 former Rockstar employees and the IWGB union:

- `rockstar-gta6-employment-tribunal` — article text says the hearing began on 10 September and gives a later rewrite date.
- `rockstar-gta6-labor-tribunal` — article text says the case was approaching the tribunal and gives an 8 September rewrite date.

Their body lengths and wording differ, and their chronology may indicate an earlier explainer followed by an update. This is a **possible update pair**, not a proven duplicate.

**Safe proposal:** retain both until source links, chronology, and substantive overlap are checked. If the second is an update, choose one canonical page and add a contextual link from the older explainer; do not delete the older URL.

### 2.3 NVIDIA / Hugging Face related pages

- `nvidia-hugging-face-2026` describes the strategic relationship between NVIDIA and Hugging Face and open-model ecosystem.
- `nvidia-huggingface-acquisition-2026` is a registered feed item whose title claims an acquisition proposal.

These are related topics but not proven duplicates. The acquisition claim needs independent source verification before any consolidation or prominent publishing.

### 2.4 Short HTML files

Three unregistered files have HTML sizes below 1,500 bytes:

- `enflame-shanghai-ai-chip-ipo-2026-09-11` — 1,147 bytes
- `latham-nvidia-inhouse-ai-2026-09-11` — 1,117 bytes
- `palantir-nvidia-sovereign-supply-chain-ai-2026-09-11` — 1,229 bytes

Their HTML includes title/H1/description/canonical fields, but the file size is a signal for editorial depth review, not proof of missing content. Do not auto-delete or auto-archive.

### 2.5 Metadata requiring manual attention

A follow-up inspection of the raw HTML confirmed the `no-mans-sky-cosmos-space-stations` meta description is complete; the earlier truncated extraction was a parser artifact. The article names GamesRadar in plain text but does not link to the source.

## 3. Existing engagement implementation — compatibility risk

The current Worker route `/api/articles/engagement` is dispatched in `worker/index.js` to `worker/article-engagement.js`.

The handler currently:
- stores each article's engagement in `amirsepehr2020/redlighte-data/articles/{slug}.json`;
- stores likes as an array of usernames;
- stores comments with UUID, user ID, username, display name, text, and timestamp;
- uses the existing `redlighte_session` cookie and HMAC signature derived from `GITHUB_TOKEN`;
- returns the last 100 comments on GET and trims stored comments to 100 on new comment writes;
- limits comment text to 1,000 characters;
- returns `Cache-Control: no-store`.

**Migration risk:** the current write path rewrites the complete JSON file through GitHub's Contents API. Concurrent writes can conflict or overwrite one another if SHA updates race. This needs explicit backup and concurrency-safe migration planning before moving engagement into D1.

**Compatibility requirement:** keep the existing endpoint and response contract working until the rebuilt frontend and imported data have been verified. Do not change auth core or Messenger as part of this migration.

## 4. Decisions not made

No decision has been made to:
- delete, archive, merge, or rewrite any of the 90 pages;
- change any canonical URL;
- change category URLs;
- import or delete likes/comments;
- provision a D1 database or R2 bucket;
- modify the Worker or authentication implementation.

## 5. Next technical audit

1. Inspect all 90 article bodies for publication date, source links, category, author, cover image, and content completeness.
2. Build an authoritative slug-to-category map, including the `tech-news` landing page.
3. Export and back up existing engagement JSON records from `redlighte-data`.
4. Check whether the current frontend depends on any fields not captured in the 37 registry records.
5. Produce a final import manifest with explicit decisions and checksums before any data migration.
