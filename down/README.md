# Redlighte Downloader

Redlighte Downloader is part of the existing `sepehrirl/redlighte` repository and is intended to be served at:

- Public route: `https://redlighte.ir/down`
- Product files: `down/`
- API prefix: `/api/downloader/`
- Runtime: the existing Redlighte Cloudflare Worker and its `ASSETS` binding.
- Authentication: the existing signed Redlighte account session; no separate account system.

## Implemented on the feature branch

- Authenticated URL inspection with bounded HTML and Open Graph media discovery.
- Direct image/video candidates from accessible HTML pages and direct media URLs.
- A global FIFO queue backed by one Durable Object; one transfer lease may be active at a time.
- Direct streaming to the browser, bounded transfer size, per-account and per-IP daily quotas, checkpoints, idle/absolute timeouts, and queued-job cancellation.
- Per-account history, duplicate enqueue idempotency, queue expiry, and per-account/per-IP/global rate limits.
- Cloudflare Worker Rate Limiting bindings and a WAF rule scoped to `/api/downloader/*`.
- PWA assets and a Persian-first responsive interface.

## Supported scope and limitations

This first version extracts directly accessible media discoverable from HTML/metadata. It is not a headless browser. JavaScript-heavy pages may not expose media candidates. HLS/DASH quality selection, transcoding, and resumable Range downloads are not guaranteed. Redirects are rejected. DRM, CAPTCHA, paywalls, login requirements, and other access controls are not bypassed.

## Security and resource limits

- HTTP/HTTPS only, standard ports, no URL credentials or IP-literal hosts.
- DNS A/AAAA preflight rejects private and reserved answers.
- 4 KiB JSON body cap, 1 MiB page cap, 12-second page-inspection timeout, and up to 30 media candidates per page.
- 2 pending jobs/account, 5 pending jobs/source IP, 100 pending globally.
- 512 MiB/transfer, 1 GiB/day/account, 5 GiB/day/source IP.
- 15-minute absolute transfer timeout and 30-second idle timeout.
- No Redlighte cookies or authorization headers are sent to third-party origins.

**Important release blocker:** DNS preflight does not pin the resolved address to the outbound socket. DNS rebinding/SSRF is not fully closed. A controlled egress or DNS-pinning layer and Cloudflare runtime acceptance are required before public launch. The Downloader is not production-ready or deployed.

## Current release state

- Branch: `feat/redlighte-downloader-down-route`
- Pull request: [#51](https://github.com/sepehrirl/redlighte/pull/51), still Draft.
- The production Worker does not yet have the `DOWNLOAD_QUEUE` Durable Object binding or Downloader Worker Rate Limiting bindings.
- No production Worker deployment or route activation has been performed.
- Changes are restricted to Downloader files and the minimum existing Worker/config/test integration. No separate repository, subdomain, DNS change, secret change, or unrelated product rewrite is part of this work.
