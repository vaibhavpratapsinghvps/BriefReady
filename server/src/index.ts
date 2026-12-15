import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { resolveMaxRequestChars } from './routes/analyze.js';
import { createGeminiExtractor, DEFAULT_GEMINI_MODEL } from './services/geminiService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const port = parsePositiveInt(process.env.PORT, 3001);
const apiKey = process.env.GEMINI_API_KEY || '';
const model = (process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
const timeoutMs = parsePositiveInt(process.env.GEMINI_TIMEOUT_MS, 25000);
const maxRequestChars = resolveMaxRequestChars(process.env.MAX_REQUEST_CHARS);
const parsedTrustProxy = Number.parseInt(process.env.TRUST_PROXY_HOPS || '0', 10);
const trustProxyHops =
  Number.isFinite(parsedTrustProxy) && parsedTrustProxy > 0 ? parsedTrustProxy : 0;
const serveClientDist = process.env.SERVE_CLIENT_DIST === 'true';
const defaultAllowedOrigin =
  serveClientDist && process.env.RENDER_EXTERNAL_URL
    ? process.env.RENDER_EXTERNAL_URL
    : 'http://localhost:5173';
const allowedOrigins = (process.env.ALLOWED_ORIGINS || defaultAllowedOrigin)
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const extractor = createGeminiExtractor({
  apiKey,
  model,
  timeoutMs,
});

const clientDistPath = serveClientDist
  ? path.resolve(__dirname, '../../client/dist')
  : undefined;

const app = createApp({
  extractor,
  allowedOrigins,
  rateLimitWindowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  rateLimitMaxRequests: parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 20),
  maxRequestChars,
  trustProxyHops,
  clientDistPath,
});

app.listen(port, () => {
  // Never log API keys or raw client requests
  console.log(`BriefReady server listening on http://localhost:${port}`);
});
