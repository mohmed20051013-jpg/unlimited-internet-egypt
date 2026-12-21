import { NextResponse } from "next/server";
import { env, telegramRequired } from "@/lib/env";
import { readTelegramBinding } from "@/lib/telegram";
import { isOutsideEgypt, requestCountry } from "@/lib/country";
import { PHONE_COOKIE, readPhoneBinding } from "@/lib/phone-binding";
import { TELEGRAM_NAME_COOKIE } from "@/lib/telegram";
import { cookies } from "next/headers";
import { getFlags } from "@/lib/cache/flags";
import { apiError, assertSameOrigin, getClientIp, ipHash, json, limitOr429, readJson } from "@/lib/security/request";
import { PARTICIPANT_TOKEN_RE, readStamp } from "@/lib/security/tokens";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { logSecurityEvent } from "@/lib/security/events";
import { voteSchema } from "@/lib/validation/vote";
import { createVote } from "@/lib/services/vote";

export const dynamic = "force-dynamic";

function cookie(req: Request, name: string): string | undefined {
  return new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.get("cookie") || "")?.[1];
}

export async function POST(req: Request) {
  const path = "/api/vote";
  try {
    const originErr = assertSameOrigin(req);
    if (originErr) return originErr;

    const flags = await getFlags();
    if (flags.maintenance) return apiError("maintenance", "الموقع في وضع الصيانة حالياً", 503);
    if (!flags.votingOpen) return apiError("voting_closed", "استقبال المشاركات متوقف مؤقتاً", 503);

    const limited = await limitOr429(req, "vote");
    if (limited) return limited;

    const raw = await readJson(req);
    if (raw instanceof NextResponse) return raw;

    const parsed = voteSchema.safeParse(raw);
    if (!parsed.success) {
      const nameIssues = parsed.error.issues.filter((i) => i.path[0] === "displayName").map((i) => i.message);
      if (nameIssues.length) {
        await logSecurityEvent({ type: "NAME_REJECTED", severity: "INFO", ipHash: ipHash(req), path, detail: { reason: nameIssues[0].slice(0, 60) } });
      }
      await logSecurityEvent({ type: "VALIDATION_FAILED", severity: "INFO", ipHash: ipHash(req), path });
      return json({ ok: false, code: "validation", message: "راجع البيانات المدخلة", fields: parsed.error.flatten().fieldErrors }, 400);
    }

    const idempotencyKey = req.headers.get("idempotency-key") || "";
    if (!/^[A-Za-z0-9-]{16,64}$/.test(idempotencyKey)) return apiError("bad_idempotency_key", "طلب غير صالح", 400);

    const pid = cookie(req, "uim_pid");
    if (!pid || !PARTICIPANT_TOKEN_RE.test(pid)) return apiError("no_session", "أعد تحميل الصفحة ثم حاول مجدداً", 400);

    // Server-side Turnstile verification (never trust the widget alone). Fails closed.
    const ts = await verifyTurnstile(parsed.data.turnstileToken, getClientIp(req));
    if (!ts.ok) {
      await logSecurityEvent({ type: "TURNSTILE_FAILED", ipHash: ipHash(req), path, detail: { reason: ts.reason } });
      return apiError("turnstile_failed", "تعذر التحقق من أنك لست روبوتاً. أعد المحاولة.", 403);
    }

    // Telegram (optional): the browser sends a short-lived signed binding, never the raw payload.
    let telegramId: string | null = null;
    const telegramProof = parsed.data.telegramBinding || cookie(req, "uim_tg");
    if (telegramProof) {
      const bound = readTelegramBinding(env().FORM_SIGNING_SECRET, telegramProof);
      if (!bound.ok) {
        await logSecurityEvent({ type: "TELEGRAM_BINDING_REJECTED", severity: "WARN", ipHash: ipHash(req), path });
        return apiError("telegram_expired", "انتهت جلسة تيليجرام. أعد الدخول ثم أرسل.", 401);
      }
      telegramId = bound.id;
    }
    if (telegramRequired() && !telegramId) {
      return apiError("telegram_required", "المشاركة تتطلب تسجيل الدخول بحساب تيليجرام.", 403);
    }

    // Visitors outside Egypt prove a +20 number first. A missing country header never blocks
    // anyone: unknown means "treat as local", which is the safe default for self-hosting and dev.
    const country = requestCountry(req);
    let phoneHash: string | null = null;
    if (isOutsideEgypt(country)) {
      const bound = readPhoneBinding(env().FORM_SIGNING_SECRET, cookie(req, PHONE_COOKIE));
      if (!bound.ok) {
        return apiError("phone_required", "التصويت مخصص لأهل مصر. لو رقمك مصري، شارك رقمك من البوت لإتمام المشاركة.", 403, { "X-Phone-Required": "1" });
      }
      phoneHash = bound.hash;
    }

    const stamp = readStamp(env().FORM_SIGNING_SECRET, cookie(req, "uim_form"));
    const fillMs = stamp === null ? null : Date.now() - stamp;

    // A Telegram-verified visitor is printed under their Telegram name; the typed name is the fallback.
    let formData = parsed.data;
    if (telegramId) {
      const rawName = (await cookies()).get(TELEGRAM_NAME_COOKIE)?.value;
      const tgName = rawName ? decodeURIComponent(rawName).trim().slice(0, 40) : "";
      if (tgName) formData = { ...parsed.data, displayName: tgName };
    }
    const outcome = await createVote(formData, { participantToken: pid, fillMs, idempotencyKey, flags, telegramId, phoneHash });

    if (outcome.kind === "invalid_reference") return apiError("invalid_reference", "المحافظة أو الفئة غير متاحة", 400);
    if (outcome.kind === "phone_used") return apiError("phone_used", "هذا الرقم مستخدم في مشاركة أخرى. كل رقم مصري يُحتسب مرة واحدة.", 409);
    if (outcome.kind === "duplicate") {
      await logSecurityEvent({ type: "DUPLICATE_VOTE", severity: "INFO", ipHash: ipHash(req), path });
      return json({ ok: false, code: "already_voted", message: "صوتك مسجّل بالفعل — هذه بطاقتك", token: outcome.token }, 409);
    }
    // The bot message is sent from the card page once the browser has rendered the card image,
    // because the photo is that render (see /api/cards/[token]/notify).
    return json({ ok: true, token: outcome.token, serial: outcome.serial, status: outcome.status, replayed: outcome.kind === "replayed" }, outcome.kind === "created" ? 201 : 200);
  } catch (err) {
    console.error("[vote] unexpected error", (err as Error).message);
    await logSecurityEvent({ type: "VOTE_INTERNAL_ERROR", severity: "WARN", path, detail: { msg: (err as Error).message.slice(0, 200) } });
    return apiError("server_error", "حدث خطأ غير متوقع. حاول لاحقاً.", 500);
  }
}
