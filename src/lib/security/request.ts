import { NextResponse } from "next/server";
import { env } from "../env";
import { hmacHex } from "./tokens";
import { hit, LIMITS } from "./ratelimit-core";
import { counterStore } from "../cache/redis";

export function getClientIp(req: Request): string {
  const h = req.headers;
  if (env().TRUST_CLOUDFLARE === "true") {
    const cf = h.get("cf-connecting-ip");
    if (cf) return cf.trim();
  }
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return h.get("x-real-ip")?.trim() || "0.0.0.0";
}

/** Pseudonymous IP identifier. The raw IP is never stored; the HMAC key is a server secret. */
export function ipHash(req: Request): string {
  return hmacHex(env().IP_HMAC_SECRET, getClientIp(req)).slice(0, 32);
}

export function json(body: unknown, status = 200, headers?: Record<string, string>) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function apiError(code: string, message: string, status: number, headers?: Record<string, string>) {
  return json({ ok: false, code, message }, status, headers);
}

/** CSRF defence in depth: SameSite cookies + Origin must match the site + custom header on state-changing requests. */
export function assertSameOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  const site = new URL(env().NEXT_PUBLIC_SITE_URL);
  if (!origin) return apiError("bad_origin", "طلب غير مسموح به", 403);
  try {
    if (new URL(origin).host !== site.host) return apiError("bad_origin", "طلب غير مسموح به", 403);
  } catch {
    return apiError("bad_origin", "طلب غير مسموح به", 403);
  }
  if (req.headers.get("x-requested-with") !== "uie") return apiError("bad_origin", "طلب غير مسموح به", 403);
  return null;
}

export async function readJson(req: Request, maxBytes = 8192): Promise<unknown | NextResponse> {
  const ct = req.headers.get("content-type") || "";
  if (!ct.includes("application/json")) return apiError("bad_content_type", "نوع الطلب غير مدعوم", 415);
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) return apiError("too_large", "حجم الطلب كبير جداً", 413);
  try {
    return JSON.parse(text);
  } catch {
    return apiError("bad_json", "بيانات غير صالحة", 400);
  }
}

export type LimitName = keyof typeof LIMITS;

/** Per-route limit on the pseudonymous IP id. Returns a 429 response or null. */
export async function limitOr429(req: Request, name: LimitName, extraKey = ""): Promise<NextResponse | null> {
  const { limit, windowSec } = LIMITS[name];
  const r = await hit(counterStore, `${name}:${ipHash(req)}${extraKey}`, limit, windowSec);
  if (r.allowed) return null;
  return apiError("rate_limited", "محاولات كثيرة. حاول مرة أخرى لاحقاً.", 429, { "Retry-After": String(r.retryAfterSec) });
}
