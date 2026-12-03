# Article body quality audit

**Snapshot:** `main` at `a74e1edf714a25a45071687029d7ea2674517c41`  
**Audit date:** 2026-12-04  
**Scope:** Read-only inspection of all 90 article detail pages under `articles/<slug>/index.html`. This review counted visible article-body words and H2/H3 sections, checked outbound links inside article bodies, and compared key metadata. It did not rewrite or remove any content.

## Executive findings

- All 90 article detail pages were inspected.
- Article body length varies widely. A substantial share of news pages are short summaries (often roughly 100–200 words), while a smaller group of guides and explainers are more substantial.
- Most inspected article bodies do not contain a clickable external source link. Only a small subset visibly links to an external source from within the article body.
- The current content layer therefore needs an editorial/source-quality pass before it can safely power a richer discovery and recommendation experience.
- These are review flags, not automatic deletion criteria. Every existing URL and article remains preserved.

## Specific findings

### 1. No Man's Sky metadata and source attribution

Page: `no-mans-sky-cosmos-space-stations`

- A second inspection of the raw HTML confirmed that the meta description is complete: `بررسی آپدیت Cosmos بازی No Man's Sky؛ ساخت ایستگاه فضایی، جست‌وجوی خرابه‌ها و محتوای تازه دهمین سالگرد.`
- The earlier extraction that showed only “No Man” was a parsing artifact; the metadata is not truncated and does not need a rewrite.
- The visible article body is about 300 words and includes several substantive sections.
- The page names `GamesRadar` as its source in plain text, but does not provide a clickable source link. The remaining editorial action is to link the source and verify the cited report.

### 2. NVIDIA / Hugging Face acquisition claim — independently verified, wording needs precision

Page: `nvidia-huggingface-acquisition-2026`

The page's central claim is supported by primary-source evidence, but its wording is less precise than the confirmed filing:

- NVIDIA's Form 8-K says it entered a definitive agreement on September 2, 2026 to acquire Hugging Face.
- The filing describes approximately $11.9 billion payable to stockholders plus up to approximately $1.0 billion in employee retention awards.
- The transaction is expected to close in the first half of 2027, subject to customary closing conditions and regulatory approvals.
- The current article describes this as a roughly $13 billion "proposal" and does not link to the filing. It should be updated to distinguish a signed definitive agreement from an unaccepted proposal, and should include a primary-source link.

Primary source: https://www.sec.gov/Archives/edgar/data/1045810/000104581026000078/nvda-20260902.htm  
Additional reporting: https://www.reuters.com/business/nvidia-buy-hugging-face-nearly-13-billion-big-bet-open-ai-models-2026-09-03/

The separate page `nvidia-hugging-face-2026` is a broader explainer about the open-model ecosystem. It is related, but not a duplicate of the acquisition story.

### 3. Rockstar employment tribunal pages are chronological coverage, not proven duplicates

Pages:
- `rockstar-gta6-labor-tribunal` — rewritten September 8, 2026; describes the case as approaching the tribunal and links to The Scottish Sun.
- `rockstar-gta6-employment-tribunal` — rewritten September 10, 2026; says the hearing begins on September 10 and provides updated context.

The chronology and differing body text support treating these as an earlier explainer and a later update, not deleting either page. The older page can link to the newer update; the newer page can optionally link back for background. Keep both URLs.

### 4. Short news pages need editorial-depth review

Examples observed below roughly 150 visible body words include:
- `latham-nvidia-inhouse-ai-2026-09-11`
- `enflame-shanghai-ai-chip-ipo-2026-09-11`
- `palantir-nvidia-sovereign-supply-chain-ai-2026-09-11`
- `future-games-show-gamescom-2026`
- `gta-6-november-2026`
- `nintendo-classics-september-2026`
- `switch-2-september-games-2026`

These pages may be valid short news briefs, but should be labeled and evaluated as briefs rather than treated as long-form articles. For each, editorial review should check whether it has enough context, attribution, a useful takeaway, and a source link.

### 5. Source-link coverage

The body audit found external hyperlinks in only a small subset of pages, including:
- `hot-wheels-infinite-rush-launch`
- `marvel-wolverine-ps5-release-date`
- `mewgenics-xbox-release`
- `nintendo-direct-switch-2-winter-2026`
- `onimusha-way-of-the-sword-million`
- `rockstar-gta6-labor-tribunal`
- `state-of-play-september-2026`
- `valheim-1-0-deep-north`
- `windows-11-memory-integrity-gaming`
- `xbox-game-pass-september-2026`

This count is based on clickable external links inside the inspected article bodies, not on whether an article may have been researched from an external source outside the HTML. Absence of a link is a transparency/verification gap, not proof that the claim is false.

## Editorial policy proposal

For future published news pages:
1. Add at least one primary or reputable source link for factual news claims.
2. Distinguish confirmed facts, company statements, third-party reporting, and speculation.
3. Label short pieces as news briefs; do not inflate them with filler just to reach a word count.
4. Include a useful explanation of why the news matters and what remains uncertain.
5. Keep `datePublished` and `dateModified` accurate; update the latter only after a substantive revision.
6. Do not merge related stories solely because they share entities or keywords.

## Implementation boundary

No article HTML, metadata, feed registry, canonical URL, sitemap entry, engagement record, Worker route, authentication code, or production setting was changed during this audit.
