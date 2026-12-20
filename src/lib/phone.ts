/**
 * Egyptian phone numbers, as Telegram hands them back.
 *
 * Telegram returns the number the account registered with, in international form, but the exact
 * shape varies ("+201012345678", "201012345678", "00201012345678", sometimes with spaces or
 * dashes). Everything is normalised to E.164 before it is checked, and only a hash of the result
 * is ever stored.
 */

export const EGYPT_DIAL_CODE = "20";

export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/[\s\-().]/g, "");
  if (s.startsWith("00")) s = `+${s.slice(2)}`;
  if (!s.startsWith("+")) {
    // Telegram sometimes omits the plus sign.
    if (/^\d{8,15}$/.test(s)) s = `+${s}`;
    else return null;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return null;
  return s;
}

/** Egyptian mobile numbers: +20 1x xxxx xxxx (10 digits after the country code). */
export function isEgyptianPhone(e164: string | null): boolean {
  if (!e164) return false;
  return new RegExp(`^\\+${EGYPT_DIAL_CODE}1[0125]\\d{8}$`).test(e164);
}

/** +201012345678 → 2010••••5678. Used in the bot reply so the person can recognise their number. */
export function maskPhone(e164: string): string {
  const digits = e164.replace(/\D/g, "");
  if (digits.length < 8) return "•••";
  return `${digits.slice(0, 4)}••••${digits.slice(-4)}`;
}
