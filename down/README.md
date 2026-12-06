# Redlighte Downloader

Downloader is a product area inside the existing `sepehrirl/redlighte` repository.

- Public route: `https://redlighte.ir/down`
- Canonical page: `down/index.html`
- Frontend: plain HTML, CSS and JavaScript, matching the current repository.
- Authentication: existing Redlighte session via same-origin `GET /api/auth/me`.
- Hosting: existing Cloudflare Worker and its static-assets binding.

## Current milestone

This commit establishes the product folder, route, responsive Persian-first interface, PWA manifest, and authenticated-account gate. The media extractor, global FIFO queue, streaming endpoint, and history are not implemented yet. The UI explicitly reports this and does not pretend to download files.

## Boundaries

- No second repository or separate subdomain.
- No changes to unrelated Redlighte products or the private `redlighte-data` repository.
- Keep changes inside `down/` plus the minimum Worker/config/test integration needed for this route.
- Reuse the current Redlighte authentication; never create a second account system.
- Never bypass DRM, CAPTCHA, paywalls, login requirements, or other access controls.
