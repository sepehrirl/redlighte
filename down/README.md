# Redlighte Downloader

Redlighte Downloader belongs to the existing `sepehrirl/redlighte` repository and is designed for `https://redlighte.ir/down`. It reuses the current Redlighte account session.

## Implemented on the feature branch

- Authenticated URL inspection and direct media discovery from accessible HTML and metadata.
- Global FIFO Durable Object queue; only one transfer lease may be active.
- Direct streaming, bounded size, per-account/IP quotas, checkpoints, idle/absolute timeouts, cancellation and private history.
- Per-account/IP/global application counters and Cloudflare edge rate limiting.
- Outbound media requests are routed through a dedicated, non-public Worker using the `global_fetch_strictly_public` compatibility flag. The main Worker no longer directly fetches user-supplied media URLs.
- Both the main Worker and egress Worker reject private/reserved DNS answers, IP-literal hosts, credentials, unusual ports and redirects.
- PWA assets and Persian-first responsive UI.

## Important security boundary

The dedicated egress Worker isolates the global-fetch compatibility behavior from the main Redlighte Worker. Cloudflare documents `global_fetch_strictly_public` as routing global fetch requests as if they were made on the public Internet; it is not documented as an IP-pinning API. DNS is still preflighted separately from the actual outbound fetch. Therefore, this architecture materially reduces same-zone/private-origin SSRF exposure, but **DNS rebinding is not considered fully proven closed until Cloudflare runtime acceptance confirms the behavior**. Do not claim strict IP pinning.

No DRM, CAPTCHA, paywall, login or other access-control bypass is implemented. JavaScript-heavy sites, adaptive HLS/DASH quality selection, transcoding and resumable Range downloads are not guaranteed.

## Free-plan quota limitation

Cloudflare Workers Free has an account-wide limit of 100,000 Worker requests/day, 10 ms CPU/request and 50 external subrequests/request. All Workers in this account share the daily request allowance. Cloudflare rate-limit counters are per data center and do not provide a global counter across the entire network. Therefore, **a distributed flood cannot be mathematically prevented from consuming the shared Free-plan request quota by this application alone**.

The only Cloudflare-native way to remove the 100,000/day ceiling is Workers Paid. That changes billing and must be approved by the account owner; no plan or billing change is performed by this project. Edge per-IP rules and application quotas reduce abuse but are not a global distributed-attack guarantee.

## Deployment order

1. Merge the reviewed PR.
2. Deploy the isolated egress Worker first: `npx wrangler deploy --config down/egress.wrangler.jsonc`.
3. Deploy the main Worker with its new service binding and Durable Object migration: `npx wrangler deploy`.
4. Run signed-in browser, private-address/DNS-rebinding, disconnect, multi-user queue and mobile acceptance tests.
5. Only then enable public Downloader use.

The egress Worker has `workers_dev=false`, no custom route and no preview URL. It is intended to be reachable only through the main Worker's service binding.

## Release state

- Branch: `feat/redlighte-downloader-down-route`
- PR: #51, Draft and not merged.
- Production Worker has not been updated with the egress service binding or Downloader Durable Object.
- No production deploy, DNS change, secret change, plan/billing change or unrelated service modification has been performed.
- Public launch remains blocked on verified SSRF runtime behavior, CI, branch reconciliation and a decision about Free-plan shared-quota risk.
