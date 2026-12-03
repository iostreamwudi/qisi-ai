const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly retryAfterSeconds: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter to protect AI generation
 * endpoints from public abuse while keeping normal teacher usage unrestricted.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): RateLimitResult {
  const now = Date.now();
  const cutoff = now - windowMs;
  const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.push(now);
  buckets.set(key, existing);

  // Opportunistic cleanup so memory stays bounded
  if (buckets.size > 2000) {
    for (const [k, stamps] of buckets.entries()) {
      const fresh = stamps.filter((ts) => ts > cutoff);
      if (fresh.length === 0) buckets.delete(k);
      else buckets.set(k, fresh);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSeconds: 0,
  };
}
