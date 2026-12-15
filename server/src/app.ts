import express, { type Express, type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { createAnalyzeRouter } from './routes/analyze.js';
import { createRateLimiter } from './middleware/rateLimiter.js';
import type { GeminiExtractor } from './services/geminiService.js';

export interface AppConfig {
  extractor: GeminiExtractor;
  allowedOrigins?: string[];
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
  maxRequestChars?: number;
  trustProxyHops?: number;
  clientDistPath?: string;
}

export function createApp(config: AppConfig): Express {
  const app = express();
  const allowedOrigins = config.allowedOrigins ?? ['http://localhost:5173'];

  app.disable('x-powered-by');
  if (typeof config.trustProxyHops === 'number' && config.trustProxyHops > 0) {
    app.set('trust proxy', config.trustProxyHops);
  } else {
    app.set('trust proxy', false);
  }

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(
    '/api',
    cors({
      origin(origin, callback) {
        // Allow same-origin / non-browser requests without Origin header and explicitly allowed origins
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

  app.use(
    '/api',
    limiter,
    createAnalyzeRouter(config.extractor, {
      maxRequestChars: config.maxRequestChars,
    })
  );

  if (config.clientDistPath && fs.existsSync(config.clientDistPath)) {
    const distDir = path.resolve(config.clientDistPath);
    const assetsDir = `${path.join(distDir, 'assets')}${path.sep}`;
    const hashedAssetPattern = /-[A-Za-z0-9_-]{6,}\.(?:js|mjs|css|woff2?|png|svg|webp)$/i;

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (path.basename(filePath).toLowerCase() === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache');
            return;
          }
          if (filePath.startsWith(assetsDir) && hashedAssetPattern.test(path.basename(filePath))) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
            return;
          }
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        },
      })
    );

    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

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
