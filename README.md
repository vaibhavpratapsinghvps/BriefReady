# BriefReady — AI-Powered Project Brief Review & Requirement Clarification

BriefReady converts informal, incomplete, or contradictory client project messages into structured, editable project briefs grounded in verbatim quotations from the original request. Every AI-extracted claim is checked server-side by an 8-rule deterministic validation pipeline (`V-01` through `V-08`) and a 5-invariant `validation_audit` gate before reaching the user.

---

## Features

- **Evidence-Grounded Review (`Review & Evidence`):** Separates `CONFIRMED`, `UNCLEAR`, `MISSING`, and `CONFLICT` items with click-to-highlight verbatim character spans and duplicate-occurrence tracking (`EXACT`, `NORMALIZED_WHITESPACE`, `AMBIGUOUS_DUPLICATE`).
- **Deterministic Brief Provenance Lock (`Project Brief`):** Builds the editable project brief strictly from verified `CONFIRMED` items and explicit exclusions (`exclusions[]`), keeping unresolved, vague, or conflicted fields marked `TO BE CONFIRMED`.
- **Actionable Deliverables Checklist (`Deliverables Checklist`):** Surfaces only confirmed deliverables as interactive checklist tasks while keeping unconfirmed items quarantined under `Excluded / Pending Confirmation`.
- **ID-Linked Client Questions (`Client Questions`):** Links prioritized (`HIGH`, `MEDIUM`, `LOW`) clarification questions directly to `UNCLEAR`, `MISSING`, and `CONFLICT` IDs, synthesizing deterministic fallback questions whenever AI questions omit downgraded gaps.
- **Accessible Clipboard Fallback:** Provides inline `role="alert"` fallback copy boxes when browser clipboard permissions fail across brief, checklist, and question exports.
- **Stateless Backend AI Proxy:** Isolates `GEMINI_API_KEY` server-side using the Gemini Interactions API (`POST /v1beta/interactions`, `gemini-3.5-flash-lite` default, `store: false`) with bounded IP rate limiting, CORS origin enforcement, input/body size limits, and security headers.

---

## Technology Stack

- **Frontend:** React 18, TypeScript, Vite 6
- **Backend:** Node.js 24 LTS, Express 4, CORS, dotenv
- **Shared Contracts:** TypeScript (`composite: true` project references), Zod (`^3.24.1`)
- **AI Service:** Google Gemini Interactions API (`gemini-3.5-flash-lite`)
- **Testing:** Vitest 2 (`tests/`)

| Workspace | Purpose |
| :--- | :--- |
| `shared/` | Shared TypeScript types & Zod runtime contracts (`@briefready/shared`) |
| `server/` | Stateless Express API (`POST /api/analyze`, `GET /api/health`) & `V-01`..`V-08` engine |
| `client/` | Four-tab interactive brief workspace & source span highlighter |
| `tests/` | Automated unit, validation, security, and endpoint tests (offline & mocked-fetch) |
| `docs/` | Verification, deployment, AI disclosure, and Round 2 submission docs |

---

## Installation & Environment Setup

- **Prerequisites:** Node.js **24.x LTS** (pinned in `.nvmrc` and `package.json`), npm 11+.
- *(Windows PowerShell note: if script execution policy blocks `npm`, use `npm.cmd` / `npx.cmd` or run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser`.)*

```bash
# 1. Install dependencies cleanly from lockfile
npm ci

# 2. Configure local environment (never commit .env)
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=<your-valid-google-ai-studio-key>
```

---

## Local Development & Verification

```bash
# Start development servers (Express backend on :3001, Vite frontend on :5173)
npm run dev

# Run TypeScript type checking across all workspaces
npm run typecheck

# Run automated offline/mocked-fetch test suite
npm test

# Build production bundles (shared -> server -> client/dist)
npm run build
```

---

## Known Limitations

- **Valid Gemini API Key Required:** Live analysis requires a valid `GEMINI_API_KEY` in `.env` (invalid/placeholder keys return `502 AI_AUTH_ERROR` / `500 SERVER_CONFIG_ERROR`). Live Gemini API and browser E2E flows have been verified locally once configured.
- **Dependency Advisory:** `zod@3.25.76` carries open high advisory `GHSA-mrhx-c7xc-m3w5` (`<4.6.6`). Client `POST /api/analyze` payloads only validate a string (`<= 15,000` chars under a `64kb` body limit) and Gemini responses are capped at `512,000` chars (`MAX_GEMINI_RESPONSE_CHARS`) before parsing; upgrading to Zod 4 requires breaking schema syntax updates.
- **Process-Local Rate Limiter:** Rate limiting (`maxTrackedIps = 5000`) lives in process memory and resets on server restart or cold start.
- **Entailment Language Scope:** The conservative `V-06` heuristic uses English token overlap, so translated summaries of Hinglish/non-English requests may conservatively downgrade to `UNCLEAR`.
- **Privacy Tier Distinction:** Setting `store: false` disables Interactions API server-side state storage only; unpaid/free Gemini API tiers may still allow Google product-improvement use and human review under Google's terms.

---

## Documentation & Repository Links

- **GitHub Repository:** https://github.com/vaibhavpratapsinghvps/BriefReady (`round2-release` branch)
- [Round 2 Hackathon Submission](./docs/ROUND2_SUBMISSION.md)
- [Verification & Adversarial Test Report](./docs/VERIFICATION_REPORT.md)
- [Production Deployment Guide](./docs/DEPLOYMENT.md)
- [AI Assistance & External Resource Disclosure](./docs/AI_ASSISTANCE_DISCLOSURE.md)
- [User Research Template](./docs/USER_RESEARCH_TEMPLATE.md)
