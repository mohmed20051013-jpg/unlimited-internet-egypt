export interface CounterStore {
  /** Atomically increments `key` (creating it with ttlSec on first hit) and returns the new count. */
  incr(key: string, ttlSec: number): Promise<number>;
}

export type RateResult = { allowed: boolean; count: number; remaining: number; retryAfterSec: number };

/** Fixed-window limiter. Window buckets are derived from `nowMs` so it is deterministic in tests. */
export async function hit(store: CounterStore, key: string, limit: number, windowSec: number, nowMs = Date.now()): Promise<RateResult> {
  const bucket = Math.floor(nowMs / (windowSec * 1000));
  const count = await store.incr(`rl:${key}:${bucket}`, windowSec + 1);
  const windowEnd = (bucket + 1) * windowSec * 1000;
  return {
    allowed: count <= limit,
    count,
    remaining: Math.max(0, limit - count),
    retryAfterSec: Math.max(1, Math.ceil((windowEnd - nowMs) / 1000))
  };
}

/** Per-route limits (requests per window). Independent keys per route. */
export const LIMITS = {
  api: { limit: 120, windowSec: 60 },
  voteInit: { limit: 20, windowSec: 600 },
  vote: { limit: 6, windowSec: 600 },
  otpStart: { limit: 3, windowSec: 3600 },
  otpVerify: { limit: 10, windowSec: 3600 },
  adminLogin: { limit: 8, windowSec: 900 },
  stats: { limit: 120, windowSec: 60 },
  telegram: { limit: 20, windowSec: 600 },
  phoneChallenge: { limit: 5, windowSec: 600 },
  phoneStatus: { limit: 120, windowSec: 600 }
} as const;
