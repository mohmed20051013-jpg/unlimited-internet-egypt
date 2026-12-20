import "./lib/redis-env";
import { NextResponse, type NextRequest } from "next/server";

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|robots.txt|sitemap.xml).*)"] };

// ---- maintenance flag (edge-safe: Upstash REST, cached 5 s per isolate) ----
let flagCache: { at: number; maintenance: boolean } = { at: 0, maintenance: false };
async function maintenanceOn(): Promise<boolean> {
  if (process.env.MAINTENANCE_MODE === "1") return true;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return false;
  if (Date.now() - flagCache.at < 5000) return flagCache.maintenance;
  try {
    const res = await fetch(`${url}/get/uim:flags`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(800) });
    const { result } = (await res.json()) as { result?: string | null };
    flagCache = { at: Date.now(), maintenance: !!result && JSON.parse(result).maintenance === true };
  } catch {
    flagCache = { at: Date.now(), maintenance: flagCache.maintenance }; // keep last known value on error
  }
  return flagCache.maintenance;
}

function buildCsp(nonce: string): string {
  const dev = process.env.NODE_ENV !== "production";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com https://telegram.org${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // Tailwind/Framer Motion inline styles; scripts remain strictly nonce-based
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self' https://challenges.cloudflare.com",
    "frame-src https://challenges.cloudflare.com https://oauth.telegram.org",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"])
  ].join("; ");
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce);

  const exempt = pathname.startsWith("/admin") || pathname.startsWith("/api/admin") || pathname === "/maintenance" || pathname === "/api/health";
  if (!exempt && (await maintenanceOn())) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ ok: false, code: "maintenance", message: "الموقع في وضع الصيانة حالياً" }, { status: 503, headers: { "Retry-After": "300" } });
    }
    const r = NextResponse.rewrite(new URL("/maintenance", req.url), { status: 503 });
    r.headers.set("Retry-After", "300");
    r.headers.set("Content-Security-Policy", csp);
    return r;
  }

  // Cheap gate only; real session validation happens server-side in admin pages and routes.
  if (pathname.startsWith("/admin") && pathname !== "/admin/login" && !req.cookies.get("uim_admin")) {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", csp);
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) res.headers.set("Cache-Control", "no-store");
  return res;
}
