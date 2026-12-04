interface RateLimitBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateLimitBucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfterMs: number;
}

/**
 * In-memory sliding-window rate limiter suitable for single-instance Node runtimes
 * and serverless warm instances without requiring external Redis.
 */
export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000,
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - windowMs;
  const existing = buckets.get(key) ?? { timestamps: [] };

  const active = existing.timestamps.filter((ts) => ts > windowStart);

  if (active.length >= maxRequests) {
    const oldest = active[0] ?? now;
    const resetAfterMs = Math.max(1000, oldest + windowMs - now);
    buckets.set(key, { timestamps: active });
    return {
      allowed: false,
      remaining: 0,
      resetAfterMs,
    };
  }

  active.push(now);
  buckets.set(key, { timestamps: active });

  // Opportunistic cleanup to prevent unbounded memory growth
  if (buckets.size > 5000) {
    for (const [bucketKey, bucket] of buckets.entries()) {
      if (bucket.timestamps.every((ts) => ts <= windowStart)) {
        buckets.delete(bucketKey);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - active.length),
    resetAfterMs: windowMs,
  };
}

export function getClientIdentifier(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'anonymous';
  }
  const realIp = headers.get('x-real-ip');
  return realIp?.trim() || 'local-client';
}
