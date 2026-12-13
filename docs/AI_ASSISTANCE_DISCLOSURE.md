# Section 12: AI Assistance & External Resource Disclosure

In accordance with Section 12 of the official BriefReady problem statement:
- **Runtime AI Integration:** BriefReady uses the Google Gemini Interactions API (`gemini-3.5-flash-lite` default, `store: false`) exclusively on the Node.js backend (`server/src/services/geminiService.ts`) for structured requirement extraction, paired with deterministic server-side verification (`V-01`–`V-08`).
- **Development Assistance:** AI coding assistance was used to structure the TypeScript workspaces, validation rules, and automated test suites, with all architectural decisions, schema constraints, and verification checks reviewed and audited against the official problem statement.
- **Open-Source Packages:** React, TypeScript, Vite, Express, CORS, dotenv, Zod, and Vitest.
