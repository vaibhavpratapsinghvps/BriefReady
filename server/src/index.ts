import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createGeminiExtractor } from './services/geminiService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const port = Number(process.env.PORT || 3001);
const apiKey = process.env.GEMINI_API_KEY || '';
const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS || 25000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

const extractor = createGeminiExtractor({
  apiKey,
  model,
  timeoutMs,
});

const app = createApp({
  extractor,
  allowedOrigins,
  rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60000),
  rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 20),
});

app.listen(port, () => {
  // Never log API keys or raw client requests
  console.log(`BriefReady server listening on http://localhost:${port}`);
});
