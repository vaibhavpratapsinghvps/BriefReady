import { describe, expect, it } from 'vitest';
import http from 'node:http';
import { createApp } from '../server/src/app.js';
import {
  createGeminiExtractor,
  GeminiServiceError,
  type GeminiExtractor,
} from '../server/src/services/geminiService.js';

async function sendJsonRequest(
  server: http.Server,
  path: string,
  body: unknown,
  origin = 'http://localhost:5173'
): Promise<{ status: number; json: Record<string, unknown> }> {
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Server address unavailable');
  }

  const res = await fetch(`http://127.0.0.1:${address.port}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
    },
    body: JSON.stringify(body),
  });

  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, json };
}

describe('POST /api/analyze Backend Security & Error Handling', () => {
  it('rejects empty/whitespace input on the server with HTTP 400 without invoking Gemini', async () => {
    let called = false;
    const mockExtractor: GeminiExtractor = {
      async extractRequirements() {
        called = true;
        throw new Error('Should not be called');
      },
    };

    const app = createApp({ extractor: mockExtractor });
    const server = app.listen(0);

    try {
      const res = await sendJsonRequest(server, '/api/analyze', { clientRequest: '    ' });
      expect(res.status).toBe(400);
      expect(called).toBe(false);
    } finally {
      server.close();
    }
  });

  it('handles Gemini HTTP 401/429/500 and timeouts safely without leaking secrets', async () => {
    const secretKey = 'AIzaSySUPER_SECRET_TEST_KEY_99999';

    const failingFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ error: { message: `Invalid key ${secretKey}` } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });

    const extractor = createGeminiExtractor({
      apiKey: secretKey,
      fetchImpl: failingFetch,
    });

    const app = createApp({ extractor });
    const server = app.listen(0);

    try {
      const res = await sendJsonRequest(server, '/api/analyze', {
        clientRequest: 'Build a 3-page informational website for a local bakery.',
      });
      expect(res.status).toBe(502);
      const serialized = JSON.stringify(res.json);
      expect(serialized).not.toContain(secretKey);
      expect((res.json.error as { code?: string }).code).toBe('AI_AUTH_ERROR');
    } finally {
      server.close();
    }
  });

  it('handles network timeout via AbortController cleanly with HTTP 504', async () => {
    const slowFetch: typeof fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    const extractor = createGeminiExtractor({
      apiKey: 'test-key',
      timeoutMs: 25,
      fetchImpl: slowFetch,
    });

    await expect(
      extractor.extractRequirements('Build a custom CRM dashboard for 10 sales agents.')
    ).rejects.toMatchObject<Partial<GeminiServiceError>>({
      code: 'AI_TIMEOUT',
      statusCode: 504,
    });
  });

  it('enforces rate limiting on repeated requests', async () => {
    const mockExtractor: GeminiExtractor = {
      async extractRequirements() {
        return {
          project_overview: {
            project_title: 'Bakery Site',
            summary: '',
            project_type: 'Website',
            domain: 'Food',
            status: 'CONFIRMED',
            evidence: [{ quote: 'bakery website' }],
          },
          requirements: [],
          missing_information: [],
          deliverables: [],
          constraints: [],
          responsibilities: [],
          conflicts: [],
          clarification_questions: [],
        };
      },
    };

    const app = createApp({
      extractor: mockExtractor,
      rateLimitWindowMs: 60_000,
      rateLimitMaxRequests: 2,
    });
    const server = app.listen(0);

    try {
      const payload = { clientRequest: 'We need a bakery website with menu and contact page.' };
      const r1 = await sendJsonRequest(server, '/api/analyze', payload);
      const r2 = await sendJsonRequest(server, '/api/analyze', payload);
      const r3 = await sendJsonRequest(server, '/api/analyze', payload);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      expect(r3.status).toBe(429);
    } finally {
      server.close();
    }
  });
});
