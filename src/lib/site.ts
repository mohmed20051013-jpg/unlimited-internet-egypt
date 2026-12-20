import { HASHTAG, SITE_NAME } from "./constants";

/**
 * Public contact channel.
 *
 * V1 told people to write to "the contact address announced on the site" and the site never
 * announced one. A made-up address would be worse than none, so the address is configuration:
 * set NEXT_PUBLIC_CONTACT_EMAIL before launch (docs/DEPLOYMENT.md, step "before you announce").
 * Until it is set, the privacy page says plainly that the address is still being set up and
 * points at the campaign hashtag, which is a channel that really exists.
 */
export function contactEmail(): string | null {
  const v = (process.env.NEXT_PUBLIC_CONTACT_EMAIL || "").trim();
  return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v) ? v : null;
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export const SITE = { name: SITE_NAME, hashtag: HASHTAG } as const;
