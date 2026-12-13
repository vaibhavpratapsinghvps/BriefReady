# BriefReady — Production Deployment Guide

## 1. Repository Root & Hosting Architecture

- **Actual Local Git Root:** `briefready/` (`C:\Users\HP\Downloads\briefready-remediated\briefready`) is the Git repository root (`package.json`, `render.yaml`, `shared/`, `server/`, `client/`, `tests/`, `docs/`).
- **Render Root Directory Rule:**
  - If you push `briefready/` directly as the GitHub repository root, leave Render's **Root Directory** blank—[`render.yaml`](../render.yaml) runs `npm ci && npm run build` and `npm run start --workspace=server` directly from the repository root.
  - If you instead create a GitHub repository from the parent folder containing `briefready/`, you **must** set Render's **Root Directory** (`rootDir`) to `briefready`.

For hackathon judging without unnecessary infrastructure (no Redis, no external database), deploy BriefReady as a **single Node.js 24 Web Service on Render** using [`render.yaml`](../render.yaml):

- **Single Origin (`SERVE_CLIENT_DIST=true`):** Express serves `/api/*` endpoints (`Cache-Control: no-store`), `index.html` (`Cache-Control: no-cache`), and content-hashed static JS/CSS assets from `client/dist/assets/` (`Cache-Control: public, max-age=31536000, immutable`).
- **Expected Cost:** **`$0/month`** on Render's Free Web Service tier.

### Free-Tier Restrictions to Know Before Deploying
- **Instance Allowance:** Render Free tier provides **750 free instance hours/month** across free web services and **512 MB RAM / 0.1 shared CPU**.
- **Idle Spin-Down & Cold Start:** Render automatically spins down free web services after **15 minutes of inactivity**, causing a **30–60 second cold start** on the next request.
- **Alternative Split Hosting (Optional):** If you host `client/` separately on a static host (e.g., Render Static Site or Cloudflare Pages — note Vercel Hobby prohibits commercial usage), set `VITE_API_BASE_URL=https://<your-backend-domain>` at frontend build time and set `ALLOWED_ORIGINS=https://<your-frontend-domain>` + `SERVE_CLIENT_DIST=false` on the backend.

---

## 2. Production Build & Start Commands

| Step | Command |
| :--- | :--- |
| Install dependencies | `npm ci` |
| Build all workspaces (`shared` → `server` → `client`) | `npm run build` |
| Start production server | `npm run start --workspace=server` |
| Health check endpoint | `GET /api/health` (returns HTTP `200` `{"status":"ok","service":"briefready-api"}`, exempt from rate limiting) |

---

## 3. Required & Optional Environment Variables

**Security rule:** Never put `GEMINI_API_KEY` or any secret in `render.yaml` or commit `.env`. Variables marked `sync: false` in `render.yaml` (`GEMINI_API_KEY` and `ALLOWED_ORIGINS`) **must be configured manually** in the Render Dashboard.

| Variable | Required | Recommended Production Value | Notes |
| :--- | :---: | :--- | :--- |
| `NODE_VERSION` | Yes | `24` | Matches `.nvmrc` and `"engines": { "node": ">=24" }`. |
| `GEMINI_API_KEY` | **Yes (`sync: false`)** | *(Configure manually in Render)* | Never prefix with `VITE_` or commit to Git. |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Optional override: `gemini-4-hydrogen` (enforces `max_output_tokens >= 32768`, omits `thinking_level="minimal"`). |
| `SERVE_CLIENT_DIST` | Yes (single-host) | `true` | Set `false` if frontend is hosted separately. |
| `TRUST_PROXY_HOPS` | Yes (behind proxy) | `1` | Required on Render/Cloudflare/Nginx so `req.ip` reads the true client IP instead of the reverse proxy IP. Keep `0` locally. |
| `ALLOWED_ORIGINS` | **Yes (`sync: false`)** | `https://<your-app-domain>` | **Must contain the actual deployed `https://...` origin** (no trailing slash). If left blank/unset, the server defaults to `http://localhost:5173` and browser `POST /api/analyze` requests will fail with `403 CORS_FORBIDDEN`. |
| `PORT` | Platform-set | `3001` (local) / platform `$PORT` | Render injects `PORT` automatically. |
| `RATE_LIMIT_WINDOW_MS` | No | `60000` | Window duration in milliseconds (positive integer). |
| `RATE_LIMIT_MAX_REQUESTS` | No | `20` | Max `/api/analyze` requests per IP per window. |
| `GEMINI_TIMEOUT_MS` | No | `25000` | Full-lifecycle `AbortController` timeout covering fetch + body read. |

---

## 4. Data Handling & Privacy Tier Notice

- **Interactions API `store: false`:** BriefReady sends `"store": false` on every `/v1beta/interactions` request to disable server-side interaction state persistence. This parameter controls interaction storage only and does **not** independently determine Google's API data-use terms.
- **Unpaid / Free Gemini API Tier:** Under Google's applicable terms (subject to regional exceptions such as the EEA, UK, and Switzerland), submitted content and generated responses on unpaid/free tiers may be used to improve Google products and may involve human review.
- **Paid Gemini API Tier:** Paid billing-enabled services operate under different data-use terms (prompts and responses are not used to improve Google products), though temporary abuse/safety/legal logging may still occur—neither `store: false` nor paid usage means zero logging or absolute privacy.
- **User Guidance:** Warn users not to submit sensitive, confidential, personal, or third-party client information without appropriate permission.

---

## 5. Step-by-Step Deployment Checklist (Awaiting Authorization)

1. Confirm `briefready/` is the pushed Git root (or set Render **Root Directory** to `briefready`), and verify `git status` shows zero `.env` files.
2. In Render Dashboard: **New → Blueprint** (or **New → Web Service**), connect the GitHub repository, and confirm `render.yaml` settings (`NODE_VERSION=24`, `npm ci && npm run build`, `npm run start --workspace=server`, health check `/api/health`).
3. Manually enter the `sync: false` environment variables in Render:
   - `GEMINI_API_KEY`: your Gemini API key
   - `ALLOWED_ORIGINS`: your exact deployed Render URL (e.g., `https://briefready.onrender.com`)
4. Deploy, verify `/api/health` returns HTTP `200`, and test `/api/analyze` in a browser.

---

## 6. Troubleshooting

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| `HTTP 403 CORS_FORBIDDEN` on `/api/analyze` | `ALLOWED_ORIGINS` unset or missing exact `https://` origin / has trailing `/` | Set `ALLOWED_ORIGINS=https://your-domain` without trailing slash in Render dashboard. |
| `HTTP 429 RATE_LIMIT_EXCEEDED` for all users | `TRUST_PROXY_HOPS` left at `0` behind reverse proxy | Set `TRUST_PROXY_HOPS=1` (or exact proxy hop count). |
| `HTTP 500 SERVER_CONFIG_ERROR` | `GEMINI_API_KEY` missing or empty in host environment | Configure `GEMINI_API_KEY` manually in Render secrets and redeploy. |
| `HTTP 502 AI_AUTH_ERROR` | Invalid or disabled Gemini API key | Verify key in Google AI Studio and update host secret. |
| First load takes 30–60s after idle period | Render free-tier 15-minute spin-down | Wait for container warm-up (normal free-tier behavior). |
