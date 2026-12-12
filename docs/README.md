# BriefReady — Project Brief Review & Requirement Clarification Platform

BriefReady converts informal, incomplete client project requests into structured, editable project briefs grounded in verbatim quotations from the original message.

## Architecture Overview

- `shared/`: Shared TypeScript types and Zod contracts (`@briefready/shared`) enforced across frontend and backend.
- `server/`: Stateless Node.js + Express API (`POST /api/analyze`) that isolates `GEMINI_API_KEY` server-side and runs the 8-rule validation gate (`V-01` through `V-08`) before returning results.
- `client/`: React + TypeScript + Vite responsive web application featuring **Review & Evidence**, **Project Brief**, **Deliverables Checklist**, and **Client Questions**.
- `tests/`: Automated Vitest unit and endpoint tests covering `V-01` through `V-08`, edge cases A–N, API error/timeout handling, and UI state formatting.

## Local Setup & Execution

1. Copy `.env.example` to `.env` and add your server-side `GEMINI_API_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Install workspace dependencies:
   ```bash
   npm install
   ```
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
