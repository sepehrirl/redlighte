# SECURITY AUDIT — Redlighte Downloader

Scope: `/down`, `/api/downloader/*` and the dedicated outbound egress Worker only.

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
- Dedicated `redlighte-downloader-egress` Worker is configured with `global_fetch_strictly_public`; its `workers_dev`, preview URLs and public routes are disabled.
- Egress worker re-validates URL scheme, credentials, host, port and DNS A/AAAA answers.
- Private/reserved IP answers, IP-literal hosts and local hostnames are rejected.
- Redirects are manual/rejected. No Redlighte cookies or Authorization headers are forwarded to third parties.
- HTML inspection remains capped at 1 MiB and 12 seconds; at most 30 candidates are returned.
- Direct streaming; 512 MiB/file cap; no full-file buffering or permanent R2 storage.

## DNS rebinding status

**Not yet proven closed.** Cloudflare documents `global_fetch_strictly_public` as routing global fetch as if from the public Internet. It is not documented as a DNS pinning API. DNS preflight and the outbound fetch are separate operations, so the exact resolved address is not cryptographically or socket-level pinned. This is a material mitigation for same-zone/private-origin routing, but Cloudflare Preview/runtime tests are required before asserting full SSRF/DNS-rebinding closure.

## Free-plan quota status

Cloudflare Workers Free currently has:
- 100,000 Worker requests/day per account.
- 10 ms CPU time/request.
- 50 external subrequests/request.

All Workers in the account share the daily request limit. Cloudflare rate-limit counters are scoped to data centers, not globally shared across the whole network. A distributed attack can use many source IPs and data centers; no Worker code or Durable Object can reject an incoming invocation before that invocation has already consumed account-level request quota.

Therefore app/WAF limits reduce abuse but **cannot guarantee protection of the shared Free-plan quota against a sufficiently distributed flood**. Removing the daily request cap requires Workers Paid; any billing change must be explicitly approved by the account owner.

## Remaining release gates

1. CI for the latest branch head must pass; currently unverified.
2. Reconcile the branch with the latest `main` commit and make the PR mergeable.
3. Deploy the egress Worker before the main Worker; service binding otherwise points to a missing service.
4. Run Cloudflare runtime acceptance for DNS rebinding/private destinations, redirects, stream cancellation, Durable Object restart recovery and multi-user FIFO.
5. Decide whether the Free-plan shared quota risk is acceptable or the account owner approves Workers Paid.

## Release decision

**Not production-ready.** No production deployment has been performed. The isolated egress architecture is implemented on the feature branch, but DNS behavior remains unverified and Free-plan distributed-flood quota protection cannot be guaranteed.
