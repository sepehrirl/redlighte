# Third-Party Integration Audit

**Review date:** 17 December 2026  
**Scope:** source-level review of the Redlighte application repository and a check of the live English/Persian Privacy Notices and Cookie Policies.  
**Result:** the source-level inventory is documented. This is not a packet capture, browser DevTools network audit, provider contract review, or certification of legal compliance.

## Executive summary

The reviewed implementation identifies the providers below. The direction matters: some requests originate in the visitor's browser, while others are made by Redlighte's Worker. The provider can generally see the request metadata and payload sent to it, but this document does not assume provider-side retention periods or contractual roles that have not been verified.

| Provider | Trigger / direction | Data categories visible from the implementation |
| --- | --- | --- |
| Cloudflare Workers platform | All hosted website/API traffic; Worker, D1, Durable Objects, static assets | Connection, request and security metadata; application records held in Cloudflare-managed resources. |
| Cloudflare Workers AI | Chat, model-based intent routing, image generation, speech transcription, memory/profile analysis, conversation summaries and article drafting; Worker-to-Cloudflare | The prompt, supplied conversation context, audio bytes, image prompt, personalization context or source text passed by the relevant feature. Payload varies by feature. |
| GitHub API / private `redlighte-data` repository | Authenticated account and feature operations; Worker-to-GitHub server-to-server | Account records, settings, chats, memory, Pulse, adaptive profile, Google mappings, Vault and game/social feature records read or written by the Worker. |
| Google OAuth / OpenID | Only when a user chooses Google sign-in or account linking; browser redirect and Worker token/JWKS requests | OAuth request metadata; Redlighte receives the Google subject identifier, email and verification state, and optional name/profile image. |
| Google Fonts | Browser loads the shared font stylesheet on applicable pages | Browser request for stylesheet and font resources plus ordinary connection metadata. |
| Google STUN | Browser uses Room Live Share/WebRTC | Connectivity checks and network-address information needed for ICE negotiation. |
| Cloudflare STUN | Browser uses Room Live Share/WebRTC | Connectivity checks and network-address information needed for ICE negotiation. |
| YouTube | A participant loads a YouTube URL in Room | Browser request for the embedded player and video interaction; YouTube may use its own cookies/storage. |
| External Room websites and media hosts | A participant loads an external URL in Room | Direct browser request to the selected host, which may receive IP/request metadata and apply its own cookies/storage. |
| News publishers | Scheduled Worker fetches RSS feeds and selected article pages | Worker-side request metadata and the requested feed/article text. The visitor's browser is not the source of the feed-fetch request. Retrieved text may subsequently be sent to Workers AI for drafting. |

## News source inventory

The Articles autopublisher source defines feeds for The Verge, Ars Technica, TechCrunch, WIRED, Engadget, MIT Technology Review, OpenAI News, Google AI, Hugging Face and Apple Newsroom. The Worker also retrieves selected article pages from these publisher hosts.

## Browser-side versus server-side boundaries

- Google Fonts, STUN, YouTube embeds and participant-selected Room URLs are browser-side connections when the relevant page or feature loads.
- Google sign-in includes a browser redirect to Google and server-side token/JWKS validation.
- Chat, speech transcription, image-generation, personalization and article-drafting model requests are sent by the Worker to Cloudflare Workers AI.
- Account and feature records are read from or written to the private GitHub data repository by the Worker. The repository credential must remain server-side.
- RSS/feed collection is performed by the Worker; it is not a direct browser request to publishers.

## SDK, analytics and advertising review

No Redlighte analytics or advertising SDK/cookie was identified in the source files reviewed for this inventory. That finding is limited to the reviewed source and must not be interpreted as proof that no analytics-like request can occur through a future feature, embedded page, browser extension or provider behavior.

## Verification limits and follow-up

The following have **not** been verified by this source review:

1. A full production browser network capture across every route, login state, feature and browser.
2. Every cookie or local-storage key that Google, YouTube, an external Room host or another provider may set in each browser/region.
3. Provider-side retention, data residency, subprocessors, contractual processor/controller roles, DPAs or transfer safeguards.
4. Cloudflare account-level logging, backup and retention settings.
5. The exact payload retained by each provider after a request completes.

Before making a legal-compliance claim, the operator must separately verify current provider documentation and contracts, applicable transfer safeguards, retention settings and production network behavior. Re-run this inventory whenever a new SDK, embed, external endpoint, model provider or data store is introduced.

## User-facing disclosure

The live Privacy Notice and Cookie Policy disclose the identified providers and distinguish browser-side connections from Worker-side requests. Their wording intentionally states that this is a source-based inventory, not a packet-level audit.
