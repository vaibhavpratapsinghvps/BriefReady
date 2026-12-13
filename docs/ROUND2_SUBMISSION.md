# BriefReady — CodeEncoders Hackathon Round 2 Submission

## A. Working Application Link
`[PENDING DEPLOYMENT — configure a valid GEMINI_API_KEY and deploy via docs/DEPLOYMENT.md]`

## B. GitHub Repository Link
https://github.com/vaibhavpratapsinghvps/BriefReady (branch: `round2-release`)

---

## C. Project Overview, Problem Being Solved & Target Users

### Project Overview
**BriefReady** is an evidence-grounded AI project scoping and requirement clarification platform. Given an informal, ambiguous, or contradictory client message, BriefReady separates **verified confirmed facts** from **unclear assumptions, missing decisions, explicit exclusions, and contradictions** before development begins.

### Problem Being Solved
Freelancers, student developers, and small software teams routinely receive vague client inquiries (e.g., *"build a modern website ASAP"*, conflicting budgets/dates, omitted hosting or content ownership, or mid-message feature retractions). Unchecked LLM summaries often hallucinate features or lock subjective adjectives into project scope, causing scope creep, missed expectations, and unpaid revisions. BriefReady solves this by pairing server-side Gemini structured extraction with an **8-rule deterministic validation pipeline (`V-01`–`V-08`)** and a **5-invariant `validation_audit` gate** so ungrounded claims never enter confirmed project scope.

### Target Users
- Independent freelance web/software developers scoping client inquiries.
- Small development agencies and student engineering teams drafting fixed-scope proposals.
- Project coordinators reviewing incomplete emails, WhatsApp messages, or intake notes before kicking off builds.

---

## D. Completed Features & Verification Status

| Category | Status | Details |
| :--- | :--- | :--- |
| **Verbatim Quote Grounding & Offsets (`V-01`, `V-02`)** | Implemented & Offline-Verified | Exact/normalized-whitespace matching, ellipsis rejection, `start_char`/`end_char` spans, duplicate occurrence tracking |
| **Scoped Vague-Term Blocker (`V-03`)** | Implemented & Offline-Verified | Blocks subjective terms (`modern`, `simple`, `ASAP`, `smart`, etc.) unless locally measured in the same clause |
| **Currency, Comma & Retraction Checks (`V-04`)** | Implemented & Offline-Verified | Supports Indian (`1,50,000`) & international (`150,000`) grouping, bidirectional `INR`/`USD`/`EUR`/`GBP` checks, sentence-scoped retraction guard |
| **Conflict Quarantine vs Sequential Milestones (`V-05`)** | Implemented & Offline-Verified | Preserves compatible sequential milestones; quarantines inverted milestones, budget/currency conflicts, and tentative ranges |
| **Conservative Entailment Heuristic (`V-06`)** | Implemented & Offline-Verified | Rule-based negation-polarity and scope-inflation check (`CONSERVATIVE_HEURISTIC`) |
| **Deterministic Brief Lock & Exclusions (`V-07`)** | Implemented & Offline-Verified | Discards raw AI overview prose; preserves explicit exclusions (`exclusions[]`); labels unresolved items `TO BE CONFIRMED` |
| **ID-Linked Question Linker (`V-08`) & 5-Invariant Audit** | Implemented & Offline-Verified | Deduplicates AI questions and synthesizes deterministic fallback questions for uncovered gaps |
| **Gemini Interactions API (`store: false`, `gemini-3.5-flash-lite`)** | Implemented & Live-Verified | Verified live against `/v1beta/interactions` with `store: false`, `x-goog-api-key`, zero sampling params, full-lifecycle `AbortController` |
| **Express Hardening & Bounded Rate Limiter** | Implemented & Locally Verified | Configurable `TRUST_PROXY_HOPS`, security headers, `Cache-Control` scoping, 64 KB body cap, pruned `maxTrackedIps` rate-limit map |
| **Four-Tab Editable Client Workspace & Clipboard Fallback** | Implemented & Live-Verified | Review & Evidence, Project Brief, Deliverables Checklist, Client Questions, plus accessible fallback copy boxes |
| **Live Gemini API End-to-End Run** | **PASS (Verified Locally)** | Succeeded on Sample 1, Sample 2 (`Confirmed: 9`, `5/5 Invariants`), and Sample 3 (`Confirmed Deliverables: 0`) |
| **Live Desktop & Mobile (`390px`) Browser E2E** | **PASS (Verified Locally)** | `0` console errors, `0` failed requests, `0` horizontal overflow at `390×844` across all 4 tabs; editing, copying, revert, and reset verified |
| **Public Deployment & User Research Interviews** | **Planned / Pending** | Blueprint ready ([DEPLOYMENT.md](./DEPLOYMENT.md)); [USER_RESEARCH_TEMPLATE.md](./USER_RESEARCH_TEMPLATE.md) awaiting genuine participant interviews |

---

## E. Actual Technology Stack, Libraries & External Services

- **Frontend:** React (`^18.3.1`), React DOM (`^18.3.1`), TypeScript (`^5.7.2`), Vite (`^6.0.3`, `@vitejs/plugin-react ^4.3.4`)
- **Backend:** Node.js `24.22.1` LTS (pinned `>=24`), Express (`^4.21.2`), CORS (`^2.8.5`), dotenv (`^16.4.7`), tsx (`^4.19.2`)
- **Shared Contracts:** TypeScript (`composite: true` project references), Zod (`^3.24.1`, resolved `3.25.76`)
- **Testing & Dev Tooling:** Vitest (`^2.1.8`), concurrently (`^9.1.0`)
- **External AI Service:** Google Gemini API (`https://generativelanguage.googleapis.com/v1beta/interactions`, default model `gemini-3.5-flash-lite`, optional override `gemini-4-hydrogen`)

---

## F. Architecture, Gemini API & Privacy / Responsible AI Safeguards

1. **Zero-Trust Validation Gate (`server/src/validators/`):**
   - `validationEngine.ts` runs `V-01`..`V-06` per extracted item before `applyConflictContaminationGuard` (`V-05`) and `briefAssembler.ts` (`V-07`) assemble `final_editable_brief`.
   - `questionLinker.ts` (`V-08`) runs after downgrades so every `UNCLEAR`, `MISSING`, and `CONFLICT` item receives a linked clarification question.
   - `verifyFiveInvariants` enforces 5 post-assembly invariants (`INV-1`..`INV-5`) and populates `validation_audit`.
2. **Gemini API Integration (`server/src/services/geminiService.ts`):**
   - Calls `POST https://generativelanguage.googleapis.com/v1beta/interactions` using header `x-goog-api-key` (never query strings or `VITE_*` client env vars), `model: "gemini-3.5-flash-lite"`, `store: false`, top-level `system_instruction`, `<client_request>` untrusted-data framing, and `response_format` JSON schema.
   - Wraps both `fetch` and `response.text()` in a single `AbortController` timeout (`GEMINI_TIMEOUT_MS`), enforces `MAX_GEMINI_RESPONSE_CHARS` (`512,000` chars) before `JSON.parse`, rejects placeholder keys (`your_gemini_api_key_here`) as `500 SERVER_CONFIG_ERROR`, and maps upstream `400 API_KEY_INVALID` / `401` / `403` to sanitized `502 AI_AUTH_ERROR`.
3. **Privacy & Responsible AI Safeguards:**
   - **UI Human-Review & Privacy Banner (`HeaderBanner.tsx`):** Clarifies that generated briefs are drafts for human review (not binding contracts) and warns users not to submit sensitive, confidential, personal, or third-party client information without appropriate permission.
   - **Interactions API `store: false` vs. Google API data-use terms:** `store: false` disables server-side Interactions API conversation state storage; it does **not** independently determine Google's API data-use terms. On unpaid/free Gemini API tiers (subject to regional exceptions such as the EEA, UK, and Switzerland), Google may use submitted content and generated responses to improve Google products and may involve human review. Paid billing-enabled services operate under different data-use terms (prompts/responses not used to improve products), though temporary abuse/safety/legal logging may still occur—neither `store: false` nor paid usage guarantees zero logging or absolute privacy.
4. **Backend Security (`server/src/app.ts`, `rateLimiter.ts`):**
   - Enforces `ALLOWED_ORIGINS` CORS checks, `64kb` JSON limit, `15,000`-char request validation, `TRUST_PROXY_HOPS` proxy configuration, security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`), scoped `Cache-Control` (`no-store` on `/api/*`, `no-cache` on `index.html`, `immutable` on hashed `/assets/*`), and bounded IP rate-limit tracking (`maxTrackedIps = 5000`).

---

## G. Changes From Original Plan / Baseline

- **Snapshot 1 Recovery:** The available starting archive was Snapshot 1 (`55,260 B`). Rather than rewriting from scratch, the existing `shared/`, `server/`, `client/`, and `tests/` architecture was preserved and hardened across four targeted waves (`composite: true` TS references, `V-01`..`V-08` rules, TSX string-literal fixes, and adversarial tests).
- **December 2026 Runtime & Gemini Migration:** Replaced deprecated `gemini-2.5-flash` and `generateContent` `temperature: 0.1` calls with `/v1beta/interactions` (`gemini-3.5-flash-lite`, `store: false`, zero sampling flags) and pinned Node.js 24 LTS (`.nvmrc` + `engines`).
- **Release Hardening:** Added bounded rate-limiter eviction, Express security headers, scoped HTTP caching, accessible clipboard error fallbacks, `400 API_KEY_INVALID` auth mapping, and Render deployment configuration (`render.yaml`).

---

## H. Testing Results & Known Limitations

### Testing Results (Observed Locally)
- `npm.cmd run typecheck`: **PASS** (exit `0`)
- `npm.cmd test`: **PASS** (exit `0` — `4` files, **`33/33` tests passed**, offline & mocked `fetch`)
- `npm.cmd run build`: **PASS** (exit `0` — `client/dist/` JS `235.12 kB`, CSS `7.04 kB`)
- `client/dist/` secret scan: **PASS** (`0` key/secret matches)
- Live Gemini API & Browser E2E (`1280×800` desktop + `390×844` mobile): **PASS** (`0` console errors, `0` failed network requests, Sample 1/2/3, all 4 tabs, quote `<mark>` highlighting, editing, all 3 copy buttons, revert, and reset verified)

### Known Limitations
- Public hosting URL and GitHub link remain pending commit/push and deployment (`render.yaml` and `docs/DEPLOYMENT.md` are prepared).
- Production dependency `zod@3.25.76` carries `GHSA-mrhx-c7xc-m3w5` (`<4.6.6`, High); untrusted HTTP client requests only pass string validation (`<= 15,000` chars under `64kb` body limit), and Gemini response text is bounded by `MAX_GEMINI_RESPONSE_CHARS` (`512,000` chars) before `JSON.parse`.
- Rate limiting uses process-local memory (resets on restart/cold start; single-instance scope).
- Conservative `V-06` entailment relies on English token overlap, so non-English/Hinglish translations with different English wording may conservatively downgrade to `UNCLEAR`.
- [USER_RESEARCH_TEMPLATE.md](./USER_RESEARCH_TEMPLATE.md) remains unpopulated pending real user interviews.

---

## I. Three Proposed Round 3 Improvements (Planned — Not Implemented)

1. **Multi-Turn Clarification Reconciliation:** Ingest client replies to generated `clarification_questions` and deterministically update matching `TO BE CONFIRMED` fields and audit provenance without overwriting already-confirmed scope.
2. **Multilingual & Domain-Specific Project Templates:** Add language-aware semantic alignment for Hinglish/regional requests alongside selectable domain rubrics (E-commerce, SaaS, Marketing Site).
3. **Team Collaboration & Shared Project Reviews:** Support shareable review links, reviewer sign-off timestamps, and Markdown/PDF scoping packet exports.

---

## J. Individual Contribution Statement

This Round 2 submission was prepared as an individual build and verification effort on the BriefReady codebase (`shared/`, `server/`, `client/`, `tests/`, `docs/`), covering deterministic validation rules (`V-01`–`V-08`), Gemini Interactions API integration, security/rate-limit hardening, automated Vitest verification, and release documentation. *(AI coding assistance is disclosed in [AI_ASSISTANCE_DISCLOSURE.md](./AI_ASSISTANCE_DISCLOSURE.md).)*
