import "../redis-env";
import type { CounterStore } from "../security/ratelimit-core.ts";

type Cmd = (string | number)[];

const url = () => process.env.UPSTASH_REDIS_REST_URL || "";
const token = () => process.env.UPSTASH_REDIS_REST_TOKEN || "";
export const redisConfigured = () => !!url() && !!token();

// ---- in-memory fallback (development / tests only; NOT shared between instances) ----
const mem = new Map<string, { v: string; exp: number }>();
function memGet(k: string) {
  const e = mem.get(k);
  if (!e) return null;
  if (e.exp && e.exp < Date.now()) {
    mem.delete(k);
    return null;
  }
  return e;
}

async function rest(commands: Cmd[]): Promise<unknown[]> {
  const res = await fetch(`${url()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: AbortSignal.timeout(1500)
  });
  if (!res.ok) throw new Error(`redis http ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((o) => {
    if (o.error) throw new Error(o.error);
    return o.result;
  });
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    if (!redisConfigured()) {
      const e = memGet(key);
      return e ? (JSON.parse(e.v) as T) : null;
    }
    const [r] = await rest([["GET", key]]);
    return typeof r === "string" ? (JSON.parse(r) as T) : null;
  } catch (err) {
    console.error("[cache] get failed", key, (err as Error).message);
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSec: number): Promise<void> {
  try {
    const s = JSON.stringify(value);
    if (!redisConfigured()) {
      mem.set(key, { v: s, exp: Date.now() + ttlSec * 1000 });
      return;
    }
    await rest([["SET", key, s, "EX", ttlSec]]);
  } catch (err) {
    console.error("[cache] set failed", key, (err as Error).message);
  }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    if (!redisConfigured()) return void mem.delete(key);
    await rest([["DEL", key]]);
  } catch (err) {
    console.error("[cache] del failed", key, (err as Error).message);
  }
}

/** Counter store for rate limiting. Fails OPEN (returns 0) if Redis is down, and logs, so a cache outage never takes the site down. DB unique constraints + Turnstile remain in force. */
export const counterStore: CounterStore = {
  async incr(key, ttlSec) {
    try {
      if (!redisConfigured()) {
        const e = memGet(key);
        const n = (e ? Number(e.v) : 0) + 1;
        mem.set(key, { v: String(n), exp: e?.exp || Date.now() + ttlSec * 1000 });
        return n;
      }
      const [n] = await rest([["INCR", key], ["EXPIRE", key, ttlSec, "NX"]]);
      return Number(n);
    } catch (err) {
      console.error("[ratelimit] store failed (fail-open)", (err as Error).message);
      return 0;
    }
  }
};
