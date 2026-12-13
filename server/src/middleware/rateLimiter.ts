import type { Request, Response, NextFunction } from 'express';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedIps?: number;
}

interface ClientWindow {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, ClientWindow>();
  const maxTrackedIps = options.maxTrackedIps ?? 5000;

  function pruneExpired(now: number): void {
    for (const [ip, entry] of hits.entries()) {
      if (now >= entry.resetAt) {
        hits.delete(ip);
      }
    }
  }

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const existing = hits.get(clientIp);

    if (!existing || now >= existing.resetAt) {
      if (existing) {
        hits.delete(clientIp);
      }
      if (hits.size >= maxTrackedIps) {
        pruneExpired(now);
        while (hits.size >= maxTrackedIps) {
          const oldestKey = hits.keys().next().value;
          if (oldestKey === undefined) break;
          hits.delete(oldestKey);
        }
      }
      hits.set(clientIp, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: `Too many analysis requests. Please wait ${retryAfterSec} seconds and try again.`,
        },
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
