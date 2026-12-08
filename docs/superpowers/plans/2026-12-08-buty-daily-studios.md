# BUTY Daily Studios Implementation Plan

> **For agentic workers:** Execute this plan task-by-task with the repository's existing Node test workflow. Each slice must pass its focused tests before the next slice.

**Goal:** Turn BUTY's initial authenticated text chat into a useful first-stage daily beauty workspace with context-aware AI and real makeup, nail, skin-care, and hair guidance modes.

**Architecture:** Keep the existing static HTML/CSS/JavaScript and Cloudflare Worker architecture. Extend only the namespaced BUTY client and `worker/buty.mjs`; retain the existing Redlighte session verifier and Workers AI binding. Conversation context remains in memory in the browser in this milestone; no chat, image, preference, or routine data is persisted.

**Tech Stack:** HTML, CSS, browser JavaScript, Cloudflare Workers, Workers AI, Node built-in test runner.

**Spec:** `BUTY_PRODUCT_BLUEPRINT.fa.md` stages 0–1; `BUTY_UX_INFORMATION_ARCHITECTURE.fa.md` sections 4–6 and 9–12; `BUTY_DESIGN_SYSTEM.fa.md`.

## Global Constraints

- Modify only BUTY-specific files, BUTY tests, and BUTY project documentation.
- Reuse the current Redlighte account session; never add a separate auth system.
- Do not change global auth, Wrangler bindings, secrets, migrations, DNS, production routing, or unrelated products.
- Do not add paid providers, new databases, or third-party integrations.
- Do not store chat history or personal routines in this milestone; keep conversation context ephemeral.
- Never diagnose skin, hair, or nail conditions, prescribe medication, rate attractiveness, or reinforce restrictive appearance ideals.
- Never claim image analysis or image generation is available; this milestone is text-only.
- No merge or production deployment without a separate explicit release decision.

## Review Focus

- Untrusted client-supplied roles or malformed history must never enter the system prompt.
- Oversized histories and messages must be rejected before invoking Workers AI.
- A session expiry during chat must not leak the previous conversation to another account.
- Switching studios must not accidentally submit a stale mode or stale prompt.
- Timeout, provider failure, and empty responses must remain visible and retryable.

---

### Task 1: Context-aware BUTY API

**Files:**
- Modify: `worker/buty.mjs`
- Test: `tests/buty-conversation.test.mjs`

**Interfaces:**
- Request: `POST /api/buty/chat` accepts either legacy `message: string` or `messages: Array<{role: 'user'|'assistant', content: string}>`, plus optional `mode: 'general'|'makeup'|'nails'|'skin'|'hair'`.
- Response: retain `{ message, model }`.
- History is capped at 16 messages, each content at 6,000 characters, and aggregate content at 18,000 characters. The final history item must be a user message.

- [ ] Add failing tests for valid multi-turn context, each supported mode's system guidance, invalid roles, invalid mode, and history limits.
- [ ] Run `node --experimental-default-type=module --test tests/buty-conversation.test.mjs` and confirm failure before implementation.
- [ ] Implement strict server-side validation and mode-specific safety-aware system guidance in `worker/buty.mjs`.
- [ ] Run focused API and conversation tests, then the full existing test set.

### Task 2: Studio navigation and client-side conversation

**Files:**
- Modify: `buty/index.html`, `buty/buty.js`, `buty/buty.css`
- Test: `tests/buty-routing.test.mjs`

**Interfaces:**
- Studio buttons use `data-buty-mode` with the API's supported mode names.
- The client sends the last 16 in-memory messages and current mode.
- Conversation context is cleared when the authenticated session becomes invalid or the user explicitly starts a new conversation.
- No browser storage is used for chat or preferences.

- [ ] Add tests for active studio state, real studio actions, and explicit text-only/privacy messaging.
- [ ] Run the focused UI test and confirm it fails.
- [ ] Implement accessible studio switching, mode-aware requests, new-chat, retry, and copy controls.
- [ ] Run the focused test and all BUTY tests.

### Task 3: Guided daily workflows

**Files:**
- Modify: `buty/index.html`, `buty/buty.js`, `buty/buty.css`
- Test: `tests/buty-routing.test.mjs`

**Interfaces:**
- Makeup, nails, skin-care, and hair workflows expose short, optional inputs and create a user-visible prompt for the selected mode.
- Inputs are preference-based, non-sensitive, and optional; no medical profile or appearance scoring.
- Skin workflow offers only general routine education and escalates persistent or concerning symptoms to a qualified professional.

- [ ] Add tests for each workflow's accessible labels and mode mapping.
- [ ] Implement real guided forms and connect them to the chat API.
- [ ] Verify keyboard, mobile, reduced-motion, and empty/error states.

### Task 4: Status, documentation, and regression

**Files:**
- Modify: `PROJECT_STATUS.md`, `BUTY_PRODUCT_BLUEPRINT.fa.md` only if status wording requires it.
- Test: all existing repository tests.

- [ ] Record what is implemented and what remains explicitly unavailable.
- [ ] Run `node --experimental-default-type=module --test worker/*.test.mjs`.
- [ ] Run `node --test tests/*.test.mjs`.
- [ ] Verify the PR contains only the intended BUTY paths and keep it Draft until manual visual and authorized live-session checks are completed.
