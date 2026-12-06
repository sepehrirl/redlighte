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
- Added unit tests for URL validation, IP classification, extraction, rate limits, FIFO, quotas, transfer checkpoints and queue expiry.
- Added per-account and per-IP strict rate limits, global rate limits, a 3-slot inspection semaphore, a 2-job per-account, 5-job per-IP, and 100-job global queue cap.
- Added 512 MiB per-transfer, 1 GiB/day per-account, and 5 GiB/day per-source-IP transfer ceilings, with 32 MiB usage checkpoints and conservative stale-stream recovery.
- Added 15-minute total and 30-second idle transfer timeouts; queued jobs expire after 6 hours.
- Added Cloudflare Worker edge rate-limit bindings and a verified WAF rate-limit rule scoped only to `/api/downloader/*`.

### Remaining before production
- Validate runtime compatibility with Wrangler/Cloudflare Preview and real Durable Object storage transactions.
- DNS rebinding is not fully solved: DNS preflight does not pin the resolved address to the outbound socket. A controlled egress/pinning layer is required before public launch.
- Browser end-to-end test of login, media discovery, FIFO contention, interrupted streams and mobile downloads.
- Verify queue recovery if the Worker or DO is restarted mid-stream.
- Confirm supported sites, media formats and size/timeout limits on the deployed Free plan.

### Validation
- Repository diff reviewed through PR #51.
- GitHub Actions at head `603a8a1efa982a2890703b07dd333c366ba88158`: Worker Validation passed; Messenger Validation passed.
- Downloader tests cover 100-request bursts, per-account/per-IP queue caps, duplicate enqueue idempotency, FIFO, per-account/per-IP daily quotas, 32 MiB crash-safe usage checkpoints and expiry (31 tests in the current branch; CI for the newest head is pending).
- Cloudflare WAF rule verified active for `/api/downloader/*`: 30 requests per 10 seconds per IP/location, 10-second block.
- Browser preview and real account-flow test: not run.
- Cloudflare branch build currently fails because the existing non-production build command uses wrangler versions upload, which cannot apply the new Durable Object migration. Applying it with wrangler deploy would touch the production Worker, so that has not been run.

## Next milestone
Complete Cloudflare Preview and browser acceptance, address DNS rebinding with controlled egress/pinning, and run multi-IP load tests. Downloader Worker code is not deployed; the path-specific WAF rule is active at the zone edge.
