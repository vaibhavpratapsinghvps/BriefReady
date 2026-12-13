# BriefReady — Project Brief Review & Requirement Clarification Platform

BriefReady converts informal, incomplete client project requests into structured, editable project briefs grounded in verbatim quotations from the original message.

## Architecture Overview

- `shared/`: Shared TypeScript types and Zod contracts (`@briefready/shared`) enforced across frontend and backend (`composite: true` project references).
- `server/`: Stateless Node.js 24 + Express API (`POST /api/analyze`) that isolates `GEMINI_API_KEY` server-side, calls the Gemini Interactions API (`gemini-3.5-flash-lite` default, explicit `store: false`, zero deprecated sampling params), and runs the 8-rule validation gate (`V-01` through `V-08`) plus 5-invariant `validation_audit`.
- `client/`: React + TypeScript + Vite responsive web application featuring **Review & Evidence**, **Project Brief**, **Deliverables Checklist**, and **Client Questions**.
- `tests/`: Automated Vitest unit and endpoint tests covering `V-01` through `V-08`, edge cases A–N, API error/timeout/privacy-flag handling, and UI state formatting.

## Runtime & Security Notes

- **Node.js 24 LTS:** Pinned via `.nvmrc` (`24`) and `"engines": { "node": ">=24" }`.
- **Stateless Gemini Posture:** Requests target `/v1beta/interactions` with `store: false` and `x-goog-api-key` header isolation. Optional `GEMINI_MODEL=gemini-4-hydrogen` overrides automatically enforce `max_output_tokens: 32768` without `thinking_level="minimal"`.
- **Reverse Proxy Rate Limiting:** Set `TRUST_PROXY_HOPS` (default `0` locally) to the exact hop count when deploying behind a reverse proxy so IP rate limiting keys on the true client IP.

## Local Setup & Execution

1. Copy `.env.example` to `.env` and add your server-side `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Install workspace dependencies:
   ```bash
   npm install
   ```
   *(On Windows PowerShell with `Restricted` execution policy, either run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` or invoke `npm.cmd` / `npx.cmd`.)*
3. Run TypeScript type checking:
   ```bash
   npm run typecheck
   ```
4. Run automated offline tests (no API key required):
   ```bash
   npm test
   ```
5. Build production bundles:
   ```bash
   npm run build
   ```
6. Start development server (Express backend on `:3001`, Vite frontend on `:5173`):
   ```bash
   npm run dev
   ```
