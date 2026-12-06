# START CODEX — Redlighte Downloader

Read `down/README.md` and every document in `down/docs/`, then inspect the repository and current branch.

## First response: inspect only
1. Confirm repository `sepehrirl/redlighte` and public path `/down`.
2. Summarize the existing Worker/static-assets architecture and route integration.
3. Inspect the existing Redlighte session implementation and `getPulseSession`; do not invent or duplicate authentication.
4. Identify exact files changed in this branch and current diff.
5. List unresolved decisions, security risks, and Cloudflare runtime limits.
6. Propose the smallest next implementation task and its tests.

Do not edit files, install dependencies, create Cloudflare resources, change secrets, or deploy in this first response. Wait for approval.

## After approval
- Work in small, testable milestones.
- Implement media extraction, global FIFO coordinator, streaming lifecycle and per-user history as separate tasks.
- Add a dedicated Durable Object namespace only after validating the Wrangler binding and migration plan.
- Prove the single-active-stream invariant with concurrency tests.
- Keep the lease until the stream actually closes or is cancelled.
- Test SSRF protections against internal IPs, DNS changes and redirects.
- Do not bypass DRM, CAPTCHA, paywalls or access controls.
- Run relevant tests after every change and record actual output.
- Keep changes within `down/**` and strictly necessary Worker/config/test integration.
- Do not deploy production or alter DNS without explicit authorization.

## Completion report
List changed files, behavior implemented, tests and results, evidence, limitations, untested acceptance cases and the next task. Maintain `down/PROJECT_STATUS.md`.
