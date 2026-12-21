/**
 * Public display name policy.
 *
 * The name is printed on the shareable card and in the gallery, so it has to look like a name:
 * letters only (Arabic or Latin), two to thirty characters, no digits, links, symbols, emoji or
 * padding, no silly repetition, and nothing abusive. Everything here runs on the server.
 */

export const NAME_REJECTED_MESSAGE = "اكتب اسمك الحقيقي من غير رموز أو أرقام";

const ALLOWED = /^[\p{Script=Arabic}a-zA-Z][\p{Script=Arabic}a-zA-Z \-]*$/u;

/** Folds the spellings people use interchangeably, so one list entry covers all of them. */
export function normalizeName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "") // diacritics and tatweel
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىی]/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Words and slurs that never belong in a public name (already normalized). */
const BLOCKED: string[] = [
  // insults
  "كلب", "كلبه", "حمار", "حماره", "حيوان", "غبي", "غبيه", "احمق", "حمقاء", "خنزير", "خنزيره",
  "شرموط", "شرموطه", "عرص", "خول", "لوطي", "زاني", "زانيه", "قحبه", "عاهره", "شاذ", "شاذه",
  "متخلف", "وسخ", "قذر", "حقير", "تافه", "معتوه", "ديوث", "خنيث", "عاهر", "منيوك", "متناك",
  "زب", "كس", "طيز", "نيك", "شرموطة",
  // incitement and violence
  "اقتل", "اقتلوا", "اذبح", "اذبحوا", "موتوا", "يسقط", "ارهابي", "ارهابيه", "داعشي", "داعش",
  "تفجير", "مجرم", "مجرمه", "خاين", "خونه", "عميل", "جاسوس",
  // sectarian and religious provocation
  "كافر", "كافره", "ملحد", "ملحده", "مرتد", "رافضي", "نصراني", "يهودي", "صليبي", "وهابي",
  "خوارج", "تكفيري", "طائفي", "طائفيه",
  // sexual
  "جنس", "جنسي", "جنسيه", "عري", "اباحي", "اباحيه", "شهواني",
  // English
  "fuck", "fucking", "shit", "bitch", "asshole", "cunt", "dick", "pussy", "whore", "slut",
  "nazi", "kike", "nigger", "faggot", "retard", "rape", "rapist", "terrorist", "isis", "kill"
];

/** Short entries are matched word by word; anything longer also matches inside the joined text. */
const isBlocked = (normalized: string): boolean => {
  const tokens = normalized.split(" ").filter(Boolean);
  const joined = normalized.replace(/ /g, "");
  return BLOCKED.some((word) => {
    if (tokens.includes(word)) return true;
    // "ك ل ب" is the same word with spaces: catch it when the whole name is short enough that
    // the match cannot be part of a longer innocent name.
    return joined.length <= 12 && joined.includes(word);
  });
};

/** Catches «أحمدأحمدأحمد», «ااااااا» and the like. */
function looksRepeated(value: string): boolean {
  const letters = value.replace(/[^\p{L}]/gu, "");
  if (!letters) return false;
  if (/(.)\1{3,}/u.test(letters)) return true;
  for (let size = 2; size <= Math.floor(letters.length / 2); size++) {
    const unit = letters.slice(0, size);
    if (unit.repeat(Math.floor(letters.length / size)) === letters && letters.length / size >= 3) return true;
  }
  return false;
}

export type NameCheck = { ok: true; value: string } | { ok: false; reason: "shape" | "repeated" | "blocked" };

export function checkDisplayName(raw: string): NameCheck {
  const value = raw.replace(/\s+/g, " ").trim();
  // Diacritics are stripped before the shape test, so «مُحَمَّد علي» is read as «محمد علي».
  const clean = value.replace(/[\u064B-\u0652\u0670\u0640]/g, "");
  const letters = clean.replace(/[^\p{L}]/gu, "");
  if (clean.length < 2 || clean.length > 30) return { ok: false, reason: "shape" };
  if (!ALLOWED.test(clean)) return { ok: false, reason: "shape" };
  if (letters.length < 2) return { ok: false, reason: "shape" };
  if (looksRepeated(value)) return { ok: false, reason: "repeated" };
  if (isBlocked(normalizeName(value))) return { ok: false, reason: "blocked" };
  return { ok: true, value };
}
