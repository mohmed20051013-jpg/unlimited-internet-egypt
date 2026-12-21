import { cacheGet, cacheSet } from "@/lib/cache/redis";

const key = (token: string) => `uim:cardimg:${token}`;

/** The card PNG rendered by the voter's own browser, kept so the bot can send it as a photo. */
export async function putCardImage(token: string, base64: string): Promise<void> {
  await cacheSet(key(token), base64, 60 * 60 * 24 * 30);
}

export async function getCardImage(token: string): Promise<string | null> {
  return cacheGet<string>(key(token));
}

export const notifiedKey = (token: string) => `uim:cardnotified:${token}`;
