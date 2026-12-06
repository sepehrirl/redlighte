# Redlighte Downloader — وضعیت پروژه

- Repository: `sepehrirl/redlighte`
- Public route: `https://redlighte.ir/down`
- Branch: `feat/redlighte-downloader-down-route`
- Pull request: #51 (Draft; not merged)
- Production deployment: not performed

## Milestone 0 — Foundation

### Completed in this branch
- Added `down/` product folder and Persian-first responsive page.
- Added Worker mapping for `/down` and `/down/`.
- Added `/down` and `/down/*` to Worker-first asset routing.
- Reused the existing same-origin `GET /api/auth/me` session check.
- Added a PWA manifest and a service worker scoped to `/down/`.
- Added product, architecture, acceptance, agent, and Codex handoff documents.
- Added focused route/auth/PWA tests.
- Included `down/**` in the existing validation workflow path filters.

### Milestone 1 — Backend implementation in this branch
- Added authenticated `/api/downloader/*` routes using the existing signed Redlighte session.
- Added bounded HTML/metadata media discovery for directly accessible images and videos.
- Added DNS A/AAAA checks that reject private/reserved destinations, reject IP literals, and disable automatic redirects.
- Added a global FIFO Durable Object with one active stream lock.
- Added direct response streaming, transfer timeout, cancellation/error release, and private per-account job history.
- Connected the UI to inspect, enqueue, queue status, cancellation, download and history restoration.
- Added unit tests for URL validation, IP classification, extraction and filenames.

### Remaining before production
- Validate runtime compatibility with Wrangler/Cloudflare Preview and real Durable Object storage transactions.
- Verify DNS rebinding protection; DNS preflight is defense-in-depth and does not pin the resolved address to the outbound socket.
- Browser end-to-end test of login, media discovery, FIFO contention, interrupted streams and mobile downloads.
- Verify queue recovery if the Worker or DO is restarted mid-stream.
- Confirm supported sites, media formats and size/timeout limits on the deployed Free plan.

### Validation
- Repository diff reviewed through PR #51.
- GitHub Actions at head `1decde6ae3f0389aff7c70c06c2a1a5882d9a38f`: Worker Validation passed; Messenger Validation passed.
- Downloader URL/IP/extraction/FIFO tests and existing Worker regression checks passed in CI.
- Browser preview and real account-flow test: not run.
- Cloudflare deployment: not run.

## Next milestone
Run CI and Cloudflare Preview validation, close the remaining DNS/stream lifecycle risks, then complete browser acceptance. No production deployment has been performed.
