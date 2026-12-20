/**
 * Public display name rule: it is printed on the shareable card, so a single
 * letter or a lone initial (e.g. «حسام د.») is not enough. Requires at least
 * two name parts, each with two or more letters.
 */
export const TWO_NAME_MESSAGE = "اكتب اسمين على الأقل: الاسم الأول واسم العائلة";

export function countNameParts(value: string): number {
  return value
    .trim()
    .split(/\s+/)
    .map((part) => part.replace(/[^\p{L}]/gu, ""))
    .filter((letters) => letters.length >= 2).length;
}

export function isTwoPartName(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;
  return countNameParts(trimmed) >= 2;
}
