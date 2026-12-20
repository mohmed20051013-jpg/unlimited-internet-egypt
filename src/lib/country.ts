import { env } from "./env.ts";

/**
 * Where the request comes from, as far as the host is willing to tell us.
 *
 * Only used to decide whether a visitor must prove an Egyptian phone number before voting.
 * A missing header is NOT treated as "foreign": local development, self-hosting and any host
 * that does not send it all fall back to "unknown", and unknown never blocks anybody.
 */
export type CountryInfo = { code: string | null; known: boolean };

export function requestCountry(req: Request): CountryInfo {
  const h = req.headers;
  const vercel = h.get("x-vercel-ip-country")?.trim().toUpperCase();
  const cf = env().TRUST_CLOUDFLARE === "true" ? h.get("cf-ipcountry")?.trim().toUpperCase() : null;
  const raw = vercel || cf;
  if (!raw || !/^[A-Z]{2}$/.test(raw) || raw === "XX" || raw === "T1") return { code: null, known: false };
  return { code: raw, known: true };
}

/** True only when the host positively says the visitor is outside Egypt. */
export function isOutsideEgypt(info: CountryInfo): boolean {
  return info.known && info.code !== "EG";
}
