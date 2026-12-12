import { Router, type Request, type Response } from 'express';
import { AnalyzeRequestPayloadSchema } from '@briefready/shared';
import { GeminiServiceError, type GeminiExtractor } from '../services/geminiService.js';
import { validateAndAssembleAnalysis } from '../validators/briefAssembler.js';

export function createAnalyzeRouter(extractor: GeminiExtractor): Router {
  const router = Router();

  router.post('/analyze', async (req: Request, res: Response): Promise<void> => {
    const parsedBody = AnalyzeRequestPayloadSchema.safeParse(req.body);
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
