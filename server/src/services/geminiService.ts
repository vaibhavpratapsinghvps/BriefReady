import { RawGeminiExtractionSchema, type RawGeminiExtraction } from '@briefready/shared';

export class GeminiServiceError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = 'GeminiServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export interface GeminiClientConfig {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface GeminiExtractor {
  extractRequirements(clientRequest: string): Promise<RawGeminiExtraction>;
}

const SYSTEM_INSTRUCTION = `You are BriefReady's precision requirement extraction auditor.
Your sole job is to extract structured requirement data strictly grounded in the user's client request.

CRITICAL RULES:
1. NEVER invent, assume, or extrapolate requirements, features, technologies, timelines, budgets, or responsibilities not explicitly written in <client_request>.
2. Every item classified as CONFIRMED or UNCLEAR MUST include at least one exact, character-for-character verbatim substring from <client_request> in its evidence array. Never paraphrase quotes or use ellipses (...).
3. Classify subjective or underspecified terms (such as "modern", "fast", "advanced", "smart", "professional", "user-friendly", "intelligent", "powerful", "simple", "clean", "ASAP", "soon") as UNCLEAR, never CONFIRMED.
4. Preserve exact numbers, currencies (e.g., INR, ₹, USD, $), dates, quantities, and party ownership. Do not assign tasks to CLIENT or VENDOR unless explicitly stated.
5. If two statements contradict each other (e.g., two incompatible deadlines or budgets), record both exact quotes in conflicts[] and mark the affected items UNCLEAR.
6. If a client explicitly retracts or cancels a feature ("forget the blog", "don't include X"), do NOT output it as a confirmed requirement or deliverable.
7. List important omitted scoping areas (e.g., deadline, budget, deliverables, content ownership, hosting/platform, completion criteria) in missing_information with status "MISSING" and evidence: null.
8. Generate prioritized clarification_questions linked by ID to UNCLEAR, MISSING, and CONFLICT items.
9. Return strictly valid JSON matching the requested schema.`;

/**
 * Strips optional markdown code fences and parses JSON safely.
 */
export function parseSafeGeminiJson(rawText: string): unknown {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new GeminiServiceError(
      'MALFORMED_AI_RESPONSE',
      'The AI service returned an empty response. Please try again.',
      502
    );
  }

  let candidate = trimmed;
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch && fencedMatch[1] !== undefined) {
    candidate = fencedMatch[1].trim();
  } else {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidate = trimmed.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    return JSON.parse(candidate);
  } catch {
    throw new GeminiServiceError(
      'MALFORMED_AI_RESPONSE',
      'The AI response could not be parsed as valid structured JSON. Please retry the analysis.',
      502
    );
  }
}

export function createGeminiExtractor(config: GeminiClientConfig): GeminiExtractor {
  const model = config.model || 'gemini-2.5-flash';
  const timeoutMs = config.timeoutMs ?? 25000;
  const fetchFn = config.fetchImpl ?? fetch;

  return {
    async extractRequirements(clientRequest: string): Promise<RawGeminiExtraction> {
      if (!config.apiKey || config.apiKey.trim().length === 0) {
        throw new GeminiServiceError(
          'SERVER_CONFIG_ERROR',
          'Server AI configuration is incomplete. Contact the administrator.',
          500
        );
      }

      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      let response: Response;
      try {
        response = await fetchFn(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            // Key sent via header rather than URL query param to prevent URL/log leakage
            'x-goog-api-key': config.apiKey,
          },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SYSTEM_INSTRUCTION }],
            },
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Analyze the following client request and return the structured JSON extraction:

<client_request>
${clientRequest}
</client_request>`,
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
            },
          }),
        });
      } catch (err: unknown) {
        clearTimeout(timer);
        if (err instanceof Error && err.name === 'AbortError') {
          throw new GeminiServiceError(
            'AI_TIMEOUT',
            'The AI analysis request timed out. Please try again with a shorter request or retry shortly.',
            504
          );
        }
        throw new GeminiServiceError(
          'AI_NETWORK_ERROR',
          'Unable to reach the AI analysis service due to a network error.',
          502
        );
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new GeminiServiceError(
            'AI_AUTH_ERROR',
            'AI service authentication failed on the server. Please check server credentials.',
            502
          );
        }
        if (response.status === 429) {
          throw new GeminiServiceError(
            'AI_RATE_LIMITED',
            'AI service quota or rate limit was reached. Please wait briefly and try again.',
            429
          );
        }
        throw new GeminiServiceError(
          'AI_UPSTREAM_ERROR',
          `AI analysis service returned an unexpected status (${response.status}).`,
          502
        );
      }

      let envelope: unknown;
      try {
        envelope = await response.json();
      } catch {
        throw new GeminiServiceError(
          'MALFORMED_AI_RESPONSE',
          'Received an unreadable payload from the AI service.',
          502
        );
      }

      const candidateText = extractCandidateText(envelope);
      const parsedPayload = parseSafeGeminiJson(candidateText);

      const validated = RawGeminiExtractionSchema.safeParse(parsedPayload);
      if (!validated.success) {
        throw new GeminiServiceError(
          'SCHEMA_VALIDATION_FAILED',
          'The AI response did not conform to the required structured brief schema.',
          502
        );
      }

      return validated.data;
    },
  };
}

function extractCandidateText(envelope: unknown): string {
  if (!envelope || typeof envelope !== 'object') {
    throw new GeminiServiceError(
      'MALFORMED_AI_RESPONSE',
      'Unexpected AI response envelope.',
      502
    );
  }
  const candidates = (envelope as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> })
    .candidates;
  const text = candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new GeminiServiceError(
      'MALFORMED_AI_RESPONSE',
      'AI response contained no generated text payload.',
      502
    );
  }
  return text;
}
