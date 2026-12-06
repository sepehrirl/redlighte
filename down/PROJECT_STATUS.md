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

### Not implemented yet
- Media extraction engine.
- SSRF-safe upstream fetch and redirect validation.
- Global FIFO queue and single-active-stream Durable Object.
- Direct media streaming and cancellation lifecycle.
- Per-user download history.

### Validation
- Repository diff reviewed through PR #51.
- Automated GitHub Actions result: pending / not yet observed.
- Browser preview and real account-flow test: not run.
- Cloudflare deployment: not run.

## Next milestone
Implement and test the authenticated URL extraction API with strict SSRF protection, before connecting queue and streaming.
