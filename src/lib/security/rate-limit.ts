/**
 * Lightweight sliding-window rate limiter with in-memory store (dev/single-instance)
 * and optional Upstash Redis extension hook.
 */
interface Bucket {
  timestamps: number[];
}

const memoryBuckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now(),
): RateLimitResult {
  const cutoff = nowMs - windowMs;
  const bucket = memoryBuckets.get(key) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => ts > cutoff);

  if (recent.length >= limit) {
    memoryBuckets.set(key, { timestamps: recent });
    const oldest = recent[0] ?? nowMs;
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: oldest + windowMs,
    };
  }

  recent.push(nowMs);
  memoryBuckets.set(key, { timestamps: recent });

  return {
    allowed: true,
    remaining: Math.max(0, limit - recent.length),
    resetAtMs: nowMs + windowMs,
  };
}

export function clearRateLimitBucketsForTest(): void {
  memoryBuckets.clear();
}
