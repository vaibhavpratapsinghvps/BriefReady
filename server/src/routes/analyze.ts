import { Router, type Request, type Response } from 'express';
import {
  createAnalyzeRequestPayloadSchema,
  DEFAULT_MAX_REQUEST_CHARS,
} from '@briefready/shared';
import { GeminiServiceError, type GeminiExtractor } from '../services/geminiService.js';
import { validateAndAssembleAnalysis } from '../validators/briefAssembler.js';

export function resolveMaxRequestChars(raw: unknown = process.env.MAX_REQUEST_CHARS): number {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_REQUEST_CHARS;
  }
  if (typeof raw !== 'string') {
    return DEFAULT_MAX_REQUEST_CHARS;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return DEFAULT_MAX_REQUEST_CHARS;
  }
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_REQUEST_CHARS;
}

export interface AnalyzeRouterOptions {
  maxRequestChars?: number;
}

export function createAnalyzeRouter(
  extractor: GeminiExtractor,
  options: AnalyzeRouterOptions = {}
): Router {
  const router = Router();
  const maxRequestChars = resolveMaxRequestChars(
    options.maxRequestChars ?? process.env.MAX_REQUEST_CHARS
  );
  const requestPayloadSchema = createAnalyzeRequestPayloadSchema(maxRequestChars);

  router.post('/analyze', async (req: Request, res: Response): Promise<void> => {
    const parsedBody = requestPayloadSchema.safeParse(req.body);
    if (!parsedBody.success) {
      const firstIssue = parsedBody.error.issues[0]?.message || 'Invalid client request payload.';
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: firstIssue,
        },
      });
      return;
    }

    const { clientRequest } = parsedBody.data;

    try {
      const rawExtraction = await extractor.extractRequirements(clientRequest);
      const validatedResult = validateAndAssembleAnalysis(clientRequest, rawExtraction);

      res.status(200).json(validatedResult);
    } catch (err: unknown) {
      if (err instanceof GeminiServiceError) {
        res.status(err.statusCode).json({
          error: {
            code: err.code,
            message: err.message,
          },
        });
        return;
      }

      // Never expose raw stack traces, request contents, or environment variables
      res.status(500).json({
        error: {
          code: 'INTERNAL_ANALYSIS_ERROR',
          message: 'An unexpected server error occurred while analyzing the project request.',
        },
      });
    }
  });

  return router;
}
