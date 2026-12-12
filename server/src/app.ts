import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import { createAnalyzeRouter } from './routes/analyze.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import type { GeminiExtractor } from './services/geminiService.js';

export interface AppConfig {
  extractor: GeminiExtractor;
  allowedOrigins?: string[];
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
}

export function createApp(config: AppConfig): Express {
  const app = express();
  const allowedOrigins = config.allowedOrigins ?? ['http://localhost:5173'];

  app.disable('x-powered-by');

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin / non-browser requests (e.g., curl or test harness without Origin header)
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      methods: ['GET', 'POST'],
      allowedHeaders: ['Content-Type'],
    })
  );

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', service: 'briefready-api' });
  });

  const limiter = createRateLimiter({
    windowMs: config.rateLimitWindowMs ?? 60_000,
    maxRequests: config.rateLimitMaxRequests ?? 20,
  });

  app.use('/api', limiter, createAnalyzeRouter(config.extractor));

  // Safe error handler for malformed JSON bodies or CORS rejections
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      });
      return;
    }
    if (err instanceof Error && err.message.includes('CORS')) {
      res.status(403).json({
        error: {
          code: 'CORS_FORBIDDEN',
          message: 'Request origin is not permitted.',
        },
      });
      return;
    }
    res.status(500).json({
      error: {
        code: 'SERVER_ERROR',
        message: 'Unexpected server error.',
      },
    });
  });

  return app;
}
