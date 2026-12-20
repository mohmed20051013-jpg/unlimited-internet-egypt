import { env } from "../env";

export type TurnstileResult = { ok: boolean; reason?: string };

/** Server-side verification. Fails CLOSED on any error: no token, network failure, invalid response. */
export async function verifyTurnstile(token: string | undefined, remoteIp?: string): Promise<TurnstileResult> {
  if (!token || token.length > 2048) return { ok: false, reason: "missing_token" };
  try {
    const body = new URLSearchParams({ secret: env().TURNSTILE_SECRET_KEY, response: token });
    if (remoteIp) body.set("remoteip", remoteIp);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(4000),
      cache: "no-store"
    });
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    const data = (await res.json()) as { success?: boolean; "error-codes"?: string[] };
    return data.success ? { ok: true } : { ok: false, reason: (data["error-codes"] ?? ["failed"]).join(",") };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}
