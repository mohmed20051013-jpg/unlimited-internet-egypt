import { z } from "zod";
import { CATEGORIES, GOVERNORATES, PROBLEM_KEYS, RENEWAL_KEYS, STANCE_KEYS } from "../constants";
import { isTwoPartName, TWO_NAME_MESSAGE } from "./name";

const tuple = <T extends string>(arr: readonly T[]) => arr as unknown as [T, ...T[]];

const nameSchema = z
  .string()
  .trim()
  .max(40, "الاسم يجب ألا يزيد عن 40 حرفاً")
  .refine((v) => !/[<>{}\u0000-\u001f]/.test(v), "الاسم يحتوي على رموز غير مسموحة")
  .refine((v) => v.length === 0 || isTwoPartName(v), TWO_NAME_MESSAGE);

export const voteSchema = z
  .object({
    displayName: nameSchema.optional(),
    governorate: z.enum(tuple(GOVERNORATES.map((g) => g.slug))),
    category: z.enum(tuple(CATEGORIES.map((c) => c.slug))),
    problem: z.enum(tuple(PROBLEM_KEYS)),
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
