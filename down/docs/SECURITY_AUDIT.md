# SECURITY AUDIT — Redlighte Downloader

Scope: `/down`, `/api/downloader/*` and the dedicated outbound egress Worker.

## Production deployment

- PR #51 merged into `main`.
- Main Worker `redlighte` version 1047 is active at 100% traffic.
- Active deployment: `5d6c851b-4b2d-40b4-8196-9b2c46abaf2f`.
- Durable Object migration tag: `v5-downloader-queue`.
- `DOWNLOAD_QUEUE` namespace: `3de7117ded644f9f845585573c385953`.
- `DOWNLOADER_EGRESS` service binding is active.
- GitHub Actions Worker Validation and Messenger Validation passed on the release commit.
- The egress Worker has no workers.dev subdomain, preview URL, custom domain or public route.

## Abuse and queue controls

- Existing signed Redlighte session required for Downloader APIs.
- Cross-site mutation requests rejected; JSON body capped at 4 KiB; URL capped at 2,048 characters.
- Worker Rate Limiting bindings: 30/account/minute and 300/IP/minute (approximate, per Cloudflare location).
- Durable Object global counters enforce endpoint-specific account/IP/global quotas.
- Inspection concurrency: 3 globally, 1/account, 1/IP.
- Queue: 2 pending/active jobs/account, 5/IP, 100 globally; duplicate enqueue is idempotent.
- History: 50/account, 1,000 globally; abandoned jobs expire.
- Transfer: one active globally, 512 MiB/file, 1 GiB/account/day, 5 GiB/IP/day, 32 MiB checkpoints, 30-second idle timeout, 15-minute absolute timeout.
- Existing WAF rule: 30 Downloader API requests/10 seconds per source IP and Cloudflare location; 10-second block.
- The WAF rule is an edge mitigation, not a global request budget.

## Outbound request architecture

- Main Worker sends user-supplied URLs only to the `DOWNLOADER_EGRESS` service binding.
- Dedicated `redlighte-downloader-egress` Worker is configured with `global_fetch_strictly_public`; its workers.dev, preview URLs and public routes are disabled.
- Egress worker re-validates URL scheme, credentials, host, port and DNS A/AAAA answers.
- Private/reserved IP answers, IP-literal hosts and local hostnames are rejected.
- Redirects are manual/rejected. No Redlighte cookies or Authorization headers are forwarded to third parties.
- HTML inspection remains capped at 1 MiB and 12 seconds; at most 30 candidates are returned.
- Direct streaming; 512 MiB/file cap; no full-file buffering or permanent R2 storage.

## DNS rebinding status

**Not yet proven closed.** Cloudflare documents `global_fetch_strictly_public` as routing global fetch as if from the public Internet. It is not documented as a DNS pinning API. DNS preflight and the outbound fetch are separate operations, so the exact resolved address is not socket-level pinned. This is a material mitigation for same-zone/private-origin routing, but runtime tests are still required before asserting full SSRF/DNS-rebinding closure.

## Free-plan quota status

Cloudflare Workers Free has:
- 100,000 Worker requests/day per account.
- 10 ms CPU time/request.
- 50 external subrequests/request.

All Workers in the account share the daily request limit. Cloudflare rate-limit counters are scoped to data centers, not globally shared across the whole network. A distributed attack can use many source IPs and data centers; no Worker code or Durable Object can reject an incoming invocation before that invocation has already consumed account-level request quota.

Therefore app/WAF limits reduce abuse but **cannot guarantee protection of the shared Free-plan quota against a sufficiently distributed flood**. Removing the daily request cap requires Workers Paid; any billing change must be explicitly approved by the account owner. No billing change was performed for this release.

## Post-deployment acceptance still required

1. Signed-in browser test using a real Redlighte account.
2. Multi-user FIFO ordering and one-active-transfer verification.
3. Stream cancellation/disconnect and Durable Object restart recovery.
4. Cloudflare runtime checks for private destinations, redirects and DNS-rebinding scenarios.
5. Mobile PWA installation and download acceptance.

## Release decision

**Deployed, with explicit residual security and plan limitations.** The Downloader is live in the main Worker, but DNS rebinding is not claimed fully closed and the Workers Free distributed-flood quota risk remains. Do not market the service as an IP-pinning proxy or as guaranteed against distributed quota exhaustion.
