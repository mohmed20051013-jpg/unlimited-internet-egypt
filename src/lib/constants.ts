export const SITE_NAME = "إنترنت غير محدود في مصر";
export const HASHTAG = "#انترنت_غير_محدود_في_مصر";
/** One share message for every path (Telegram, WhatsApp, X, native share, copy). The link is added at the end. */
export const SHARE_TEXT =
  "أشارك في استطلاع آراء مستخدمي الإنترنت في مصر حول ساعات الباقات ومعدلات الاستهلاك الشهري وتكلفة الباقات الإضافية. شارك تجربتك من هنا:";
export const CONSENT_VERSION = "2026-12";

export type StatusKey = "RECEIVED" | "AUTO_VERIFIED" | "VERIFIED" | "UNDER_REVIEW" | "REJECTED";
export type StanceKey = "SUPPORT" | "OPPOSE" | "UNSURE";
export type ProblemKey =
  | "QUOTA_EXHAUSTED_EARLY"
  | "EXTRA_PACKAGE_COST"
  | "UNFAIR_PRICING"
  | "DEMAND_UNLIMITED"
  | "THROTTLED_SPEED"
  | "LANDLINE_BILL"
  | "OTHER";

/**
 * The problems offered in the vote wizard, in order. THROTTLED_SPEED is retired: the database enum
 * keeps the value so older rows still read correctly, but it is never offered or counted again.
 */
export const OFFERED_PROBLEM_KEYS: ProblemKey[] = [
  "QUOTA_EXHAUSTED_EARLY",
  "EXTRA_PACKAGE_COST",
  "UNFAIR_PRICING",
  "DEMAND_UNLIMITED",
  "LANDLINE_BILL",
  "OTHER"
];
/** A participant can pick several problems; this caps the stored list. */
export const MAX_PROBLEMS = OFFERED_PROBLEM_KEYS.length;
export type RenewalKey = "ONE" | "TWO" | "THREE" | "FOUR" | "FIVE_PLUS";

/** Statuses that count in public statistics. UNDER_REVIEW and REJECTED never do. */
export const COUNTED_STATUSES: StatusKey[] = ["RECEIVED", "AUTO_VERIFIED", "VERIFIED"];

/**
 * One label per state, and each label says exactly what the state means.
 * These were the confusing ones in V1: "المشاركات المستلمة" was used for two different
 * numbers (all rows vs. counted rows), so the same figure appeared to disagree with itself.
 */
export const STATUS_LABELS: Record<StatusKey, string> = {
  RECEIVED: "مستلمة (بانتظار الفحص الآلي)",
  AUTO_VERIFIED: "اجتازت التحقق الآلي",
  VERIFIED: "موثقة برقم هاتف",
  UNDER_REVIEW: "قيد المراجعة",
  REJECTED: "مرفوضة"
};

export const STATUS_SHORT: Record<StatusKey, string> = {
  RECEIVED: "مستلمة",
  AUTO_VERIFIED: "تحقق آلي",
  VERIFIED: "موثقة بالهاتف",
  UNDER_REVIEW: "قيد المراجعة",
  REJECTED: "مرفوضة"
};

export const STATUS_TONE: Record<StatusKey, "neutral" | "teal" | "success" | "warn" | "danger"> = {
  RECEIVED: "neutral",
  AUTO_VERIFIED: "teal",
  VERIFIED: "success",
  UNDER_REVIEW: "warn",
  REJECTED: "danger"
};

export const STANCE_LABELS: Record<StanceKey, string> = {
  SUPPORT: "أؤيد",
  OPPOSE: "لا أؤيد",
  UNSURE: "غير متأكد"
};

export const PROBLEM_LABELS: Record<ProblemKey, string> = {
  QUOTA_EXHAUSTED_EARLY: "الباقة تنتهي قبل نهاية الشهر",
  EXTRA_PACKAGE_COST: "تكلفة الباقات الإضافية",
  UNFAIR_PRICING: "سعر الباقات مقارنة بحجم الاستخدام",
  DEMAND_UNLIMITED: "أفضّل باقات غير محدودة",
  LANDLINE_BILL: "دفع فاتورة التليفون الأرضي كل ٣ شهور رغم إنه مش مستخدم",
  // Legacy label, kept only so rows recorded before the option was retired still render.
  THROTTLED_SPEED: "انخفاض السرعة بعد انتهاء الباقة (خيار قديم)",
  OTHER: "مشكلة أخرى"
};

export const RENEWAL_LABELS: Record<RenewalKey, string> = {
  ONE: "مرة واحدة",
  TWO: "مرتان",
  THREE: "ثلاث مرات",
  FOUR: "أربع مرات",
  FIVE_PLUS: "خمس مرات أو أكثر"
};

/** "5+" is counted as 5, so the computed average is a LOWER BOUND. The UI says so. */
export const RENEWAL_VALUE: Record<RenewalKey, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE_PLUS: 5 };

/** Offered problems = accepted by validation and shown in statistics. */
export const PROBLEM_KEYS = OFFERED_PROBLEM_KEYS;
export const RENEWAL_KEYS = Object.keys(RENEWAL_LABELS) as RenewalKey[];
export const STANCE_KEYS = Object.keys(STANCE_LABELS) as StanceKey[];

export type CategoryDef = { slug: string; nameAr: string };
export const CATEGORIES: CategoryDef[] = [
  { slug: "remote-dev", nameAr: "عامل عن بُعد أو مبرمج" },
  { slug: "student-researcher", nameAr: "طالب أو باحث" },
  { slug: "household", nameAr: "استخدام منزلي أو أسري" },
  { slug: "creator", nameAr: "صانع محتوى أو مصمم" },
  { slug: "business-owner", nameAr: "صاحب عمل" },
  { slug: "other", nameAr: "أخرى" }
];

export type GovernorateDef = { slug: string; nameAr: string };

/**
 * The 27 governorates. Order is geographic (north to south, west to east within a band) so
 * that a select list reads naturally. `src/lib/geo/egypt-map.ts` holds the matching SVG
 * outlines; a unit test fails if the two lists ever diverge.
 */
export const GOVERNORATES: GovernorateDef[] = [
  { slug: "matrouh", nameAr: "مطروح" },
  { slug: "alexandria", nameAr: "الإسكندرية" },
  { slug: "beheira", nameAr: "البحيرة" },
  { slug: "kafr-el-sheikh", nameAr: "كفر الشيخ" },
  { slug: "gharbia", nameAr: "الغربية" },
  { slug: "monufia", nameAr: "المنوفية" },
  { slug: "damietta", nameAr: "دمياط" },
  { slug: "dakahlia", nameAr: "الدقهلية" },
  { slug: "sharqia", nameAr: "الشرقية" },
  { slug: "qalyubia", nameAr: "القليوبية" },
  { slug: "port-said", nameAr: "بورسعيد" },
  { slug: "ismailia", nameAr: "الإسماعيلية" },
  { slug: "cairo", nameAr: "القاهرة" },
  { slug: "giza", nameAr: "الجيزة" },
  { slug: "suez", nameAr: "السويس" },
  { slug: "north-sinai", nameAr: "شمال سيناء" },
  { slug: "south-sinai", nameAr: "جنوب سيناء" },
  { slug: "faiyum", nameAr: "الفيوم" },
  { slug: "beni-suef", nameAr: "بني سويف" },
  { slug: "minya", nameAr: "المنيا" },
  { slug: "asyut", nameAr: "أسيوط" },
  { slug: "new-valley", nameAr: "الوادي الجديد" },
  { slug: "sohag", nameAr: "سوهاج" },
  { slug: "qena", nameAr: "قنا" },
  { slug: "luxor", nameAr: "الأقصر" },
  { slug: "red-sea", nameAr: "البحر الأحمر" },
  { slug: "aswan", nameAr: "أسوان" }
];

export const governorateName = (slug: string) => GOVERNORATES.find((g) => g.slug === slug)?.nameAr ?? slug;
export const categoryName = (slug: string) => CATEGORIES.find((c) => c.slug === slug)?.nameAr ?? slug;

export const ADMIN_ROLES = [
  { key: "SUPER_ADMIN", nameAr: "مدير عام" },
  { key: "SECURITY_ADMIN", nameAr: "مسؤول أمن" },
  { key: "MODERATOR", nameAr: "مشرف" },
  { key: "ANALYTICS_VIEWER", nameAr: "مطّلع على التحليلات" }
] as const;
