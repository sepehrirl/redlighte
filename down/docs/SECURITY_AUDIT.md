# SECURITY AUDIT — Redlighte Downloader

Audit scope: `/down` and `/api/downloader/*` only. This is not a review of unrelated Redlighte services.

## Current controls in the branch

### Request admission and abuse limits
- Every Downloader API request requires the existing signed Redlighte session, except the IP edge limiter which runs before session lookup.
- Cross-site requests are rejected using Origin and Sec-Fetch-Site checks.
- Request JSON bodies are read with a 4 KiB cap; URL inputs are limited to 2,048 characters.
- Cloudflare Worker Rate Limiting bindings: 30 requests/minute per account and 300/minute per IP, approximate and scoped per Cloudflare location.
- Strict counters in the global Durable Object:
  - Inspect: 5/account, 15/IP, 60/global per minute.
  - Enqueue: 10/account, 30/IP, 120/global per minute.
  - Download claim: 5/account, 10/IP, 100/global per 10 minutes.
  - Queue refresh: 30/account, 120/IP, 600/global per minute.
  - Job status: 60/account, 240/IP, 1,200/global per minute.
  - Cancel: 20/account, 60/IP, 300/global per minute.
- A Cloudflare WAF rate-limit rule is active and scoped to `/api/downloader/*`: 30 requests per 10 seconds per source IP and Cloudflare location, with a 10-second block.
- Inspection concurrency is limited to 3 globally, 1 per account, and 1 per source IP.
- Queue status polling in the UI is limited to once every 10 seconds.
- Shared-network tradeoff: the 5-job/IP cap, 5 GiB/day/IP quota and WAF burst rule can throttle legitimate users behind a busy school, office or carrier NAT.

### Queue and storage bounds
- Maximum 2 queued/active jobs per account, 5 pending/active jobs per source IP, and 100 pending/active jobs globally. Repeated enqueue of the same URL by the same account returns the existing pending job instead of creating duplicates.
- Terminal history is bounded to 50 jobs/account and 1,000 jobs globally.
- Abandoned queued jobs expire after 6 hours.
- Job IDs are random UUIDs; job reads, cancellation and claims are owner-scoped.
- Queue and history responses do not expose source URLs or other users' jobs.

### Outbound requests and transfer bounds
- Only HTTP/HTTPS hostnames on standard ports 80/443 are accepted. URL credentials, IP literals, localhost/local names and non-public DNS answers are rejected.
- A/AAAA DNS preflight rejects private, link-local and reserved addresses; automatic redirects are disabled.
- DNS preflight is not a DNS pin: the final outbound fetch resolves the hostname separately. This is a known SSRF/DNS-rebinding gap, not a fully mitigated condition.
- HTML inspection is capped at 1 MiB and 12 seconds; at most 30 media candidates are returned.
- No Redlighte cookies or authorization headers are forwarded to third-party origins.
- One global media stream can be active at a time.
- Each transfer is capped at 512 MiB; each account is capped at 1 GiB/day and each source IP at 5 GiB/day across accounts.
- Usage is checkpointed every 32 MiB; stale-stream recovery conservatively accounts for up to one additional 32 MiB checkpoint window.
- A transfer has a 15-minute absolute timeout and a 30-second idle timeout.
- Direct streaming is used; media is not buffered in full or stored permanently in R2.
- Content-Length is accepted only as a bounded decimal integer; upstream transfer is aborted when the incoming client request is aborted.
- `application/octet-stream` is accepted only when the derived filename has a known media extension.

## Abuse scenarios covered by automated tests

| Scenario | Expected control |
|---|---|
| 100 inspect requests from one account | Account/global rate limits plus 3-global/1-account inspection semaphore |
| 100 enqueue requests from one account | 2 pending/account, 5 pending/IP, 10 enqueue/account/minute, edge limits |
| 100 requests from one IP across accounts | WAF/IP edge and strict IP limits; at most 5 pending jobs and 1 simultaneous inspection lease |
| 100 simultaneous downloads | One global active lease; other claims receive conflict/queue responses |
| Queue filled by one account | Account can occupy at most 2 pending slots; duplicate URLs are idempotent while pending |
| Queue filled by many accounts | Global pending cap of 100; excess returns 429 |
| Repeated history growth | 50/account and 1,000/global retention caps |
| Abandoned queue entries | Expire after 6 hours |
| Very large media | 512 MiB/file, 1 GiB/account/day and 5 GiB/source-IP/day limits |
| Slow/stalled upstream | 30-second idle timeout and 15-minute absolute timeout |
| Cross-site request attempts | Origin and Fetch Metadata checks |
| Private/reserved destination | URL and DNS A/AAAA validation; redirects rejected |
| Malformed or oversized Content-Length | Decimal, safe-integer and transfer-cap validation |
| Browser disconnect | Incoming request abort signal is wired to abort the upstream stream and release the queue lease |

## Remaining risks — release blockers

1. **DNS rebinding / SSRF is not fully closed.** DNS is checked before the outbound fetch, but the resolved address is not pinned to the socket used by fetch. A hostile hostname could theoretically return a public address during preflight and a private address during the later connection. A controlled egress/pinning layer and runtime tests are required before public launch.
2. **Free-plan Worker request quota is shared.** Cloudflare confirms `redlighte.ir` is served by the existing `redlighte` Worker. Downloader requests share the account-wide Free-plan daily Worker request allowance (100,000 requests/day) with the rest of the site. A sufficiently distributed flood can still consume that allowance despite per-IP controls. The WAF rule is per IP/location, not a global network-wide counter.
3. **Rate-limit bindings are approximate and per Cloudflare location.** They are an early abuse layer, not strict global quotas. The Durable Object counters provide strict global limits for authenticated Downloader operations.
4. **No production runtime acceptance yet.** Cloudflare Preview, real login/browser flow, multi-IP load, disconnects, DO restart recovery and mobile downloads still need testing.
5. **The single global Durable Object is a deliberate coordination bottleneck** because the product requires one global FIFO and one active stream. Its capacity should be measured in Preview under realistic concurrent polling and enqueue traffic.
6. **Free-plan CPU budget needs runtime verification.** Workers Free allows 10 ms CPU per HTTP request and 50 subrequests per invocation. The transfer path streams instead of buffering, and checkpoints every 32 MiB, but its per-chunk TransformStream work has not been measured on Cloudflare. A large transfer could hit CPU limits even when its wall-clock timeout has not elapsed.

## CI evidence
- Two successful Worker Validation and Messenger Validation runs are visible for an earlier branch commit. The available job-step list did not show the Downloader test step, so those runs are not counted as proof for the Downloader test suite.
- The branch now contains 33 Downloader tests, including the new bounded Content-Length and client-disconnect wiring tests. CI for the latest corrective commits is still pending/unverified.
- No production deployment has been performed. The PR remains Draft.

## Release decision
**Not production-ready yet.** The application-level abuse limits and scoped Cloudflare edge rule are in place, but DNS rebinding/egress validation and Cloudflare Preview/browser acceptance remain blockers.
