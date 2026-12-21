import { z } from "zod";
import { CATEGORIES, GOVERNORATES, MAX_PROBLEMS, PROBLEM_KEYS, RENEWAL_KEYS, STANCE_KEYS } from "../constants";
import { isTwoPartName, TWO_NAME_MESSAGE } from "./name";
import { checkDisplayName, NAME_REJECTED_MESSAGE } from "./name-policy";

const tuple = <T extends string>(arr: readonly T[]) => arr as unknown as [T, ...T[]];

const nameSchema = z
  .string()
  .trim()
  .max(40, NAME_REJECTED_MESSAGE)
  .superRefine((v, ctx) => {
    if (v.length === 0) return; // the name is optional; the card prints a fallback
    const check = checkDisplayName(v);
    if (!check.ok) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: NAME_REJECTED_MESSAGE });
      return;
    }
    if (!isTwoPartName(v)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: TWO_NAME_MESSAGE });
  });

export const voteSchema = z
  .object({
    displayName: nameSchema.optional(),
    governorate: z.enum(tuple(GOVERNORATES.map((g) => g.slug))),
    category: z.enum(tuple(CATEGORIES.map((c) => c.slug))),
    /** One or more problems; a participant may pick several. Duplicates are dropped. */
    problems: z
      .array(z.enum(tuple(PROBLEM_KEYS)))
      .min(1, { message: "اختر مشكلة واحدة على الأقل." })
      .max(MAX_PROBLEMS)
      .transform((list) => [...new Set(list)]),
    renewals: z.enum(tuple(RENEWAL_KEYS)),
    stance: z.enum(tuple(STANCE_KEYS)),
    consentProcessing: z.literal(true, { message: "الموافقة على معالجة البيانات مطلوبة" }),
    showNameInGallery: z.boolean().default(false),
    turnstileToken: z.string().min(10).max(2048),
    /** Short-lived signed proof from /api/telegram/verify. Absent when Telegram is not used. */
    telegramBinding: z.string().max(200).optional(),
    /** honeypot: real users never fill this */
    website: z.string().max(200).optional()
  })
  .strict();

export type VoteInput = z.infer<typeof voteSchema>;

export const otpStartSchema = z.object({ phone: z.string().regex(/^\+[1-9]\d{7,14}$/, "أدخل الرقم بالصيغة الدولية مثل +201001234567"), turnstileToken: z.string().min(10).max(2048) }).strict();
export const otpVerifySchema = z.object({ phone: z.string().regex(/^\+[1-9]\d{7,14}$/), code: z.string().regex(/^\d{4,8}$/) }).strict();
