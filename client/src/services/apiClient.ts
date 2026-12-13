import {
  BriefReadyAnalysisOutputSchema,
  type BriefReadyAnalysisOutput,
} from '@briefready/shared';

export class ApiClientError extends Error {
  public readonly code: string;
  public readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

/**
 * Calls the server-side POST /api/analyze endpoint.
 * Never handles or stores any Gemini API key on the frontend.
 */
export async function analyzeClientRequest(
  clientRequest: string,
  signal?: AbortSignal
): Promise<BriefReadyAnalysisOutput> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ clientRequest }),
      signal,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError(
        'REQUEST_ABORTED',
        'The analysis request was cancelled or timed out.',
        408
      );
    }
    throw new ApiClientError(
      'NETWORK_ERROR',
      'Could not connect to the BriefReady server. Please verify the backend is running.',
      0
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiClientError(
      'INVALID_SERVER_RESPONSE',
      `Server returned an unreadable response (HTTP ${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    const errObj =
      body && typeof body === 'object' && 'error' in body
        ? (body as { error?: { code?: string; message?: string } }).error
        : undefined;
    throw new ApiClientError(
      errObj?.code || 'API_ERROR',
      errObj?.message || `Analysis failed with status ${response.status}.`,
      response.status
    );
  }

  const parsed = BriefReadyAnalysisOutputSchema.safeParse(body);
  if (!parsed.success) {
    throw new ApiClientError(
      'CONTRACT_MISMATCH',
      'Received an unexpected data structure from the analysis server.',
      502
    );
  }

  return parsed.data;
}
