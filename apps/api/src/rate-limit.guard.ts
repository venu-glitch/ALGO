import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';

export const RATE_LIMIT_METADATA_KEY = 'algo:rate_limit';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  keyPrefix: string;
}

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_METADATA_KEY, options);

interface Bucket {
  timestamps: number[];
  windowMs: number;
}

export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, Bucket>();

  check(
    key: string,
    limit: number,
    windowMs: number,
    now = Date.now(),
  ): { allowed: boolean; remaining: number; retryAfterSec: number } {
    const cutoff = now - windowMs;
    const existing = this.buckets.get(key);
    const active = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (active.length >= limit) {
      const oldest = active[0] ?? now;
      const retryAfterMs = Math.max(1000, oldest + windowMs - now);
      this.buckets.set(key, { timestamps: active, windowMs });
      return {
        allowed: false,
        remaining: 0,
        retryAfterSec: Math.ceil(retryAfterMs / 1000),
      };
    }

    active.push(now);
    this.buckets.set(key, { timestamps: active, windowMs });

    if (this.buckets.size > 10_000) {
      for (const [bucketKey, bucket] of this.buckets.entries()) {
        const bucketCutoff = now - bucket.windowMs;
        if (bucket.timestamps.every((ts) => ts <= bucketCutoff)) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, limit - active.length),
      retryAfterSec: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const globalRateLimiter = new SlidingWindowRateLimiter();

@Injectable()
export class RateLimitGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const options = Reflect.getMetadata(
      RATE_LIMIT_METADATA_KEY,
      handler,
    ) as RateLimitOptions | undefined;
    if (!options) return true;

    const http = context.switchToHttp();
    const req = http.getRequest();
    const res = http.getResponse();

    // Relies on Express `trust proxy` (configured in main.ts when TRUST_PROXY=1)
    // rather than manually trusting the caller-spoofable leftmost X-Forwarded-For entry.
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const subject = req.userId ? `user:${req.userId}` : `ip:${ip}`;
    const key = `${options.keyPrefix}:${subject}`;

    const result = globalRateLimiter.check(key, options.limit, options.windowMs);
    if (res?.setHeader) {
      res.setHeader('X-RateLimit-Limit', String(options.limit));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    }

    if (!result.allowed) {
      if (res?.setHeader) {
        res.setHeader('Retry-After', String(result.retryAfterSec));
      }
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Too many requests. Please slow down and try again later.',
          retry_after_sec: result.retryAfterSec,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
