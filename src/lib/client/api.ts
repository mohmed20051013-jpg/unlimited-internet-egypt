export type ApiFailure = { ok: false; status: number; code?: string; message: string; fields?: Record<string, string[]>; data?: unknown };

const NETWORK_MESSAGE = "تعذر الاتصال بالخادم. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.";

/**
 * One fetch wrapper for every client call.
 * - Always sends the CSRF marker header the API requires.
 * - Turns network failures, non-JSON bodies and timeouts into the same shape,
 *   so screens can show one clear Arabic message instead of a raw error.
 */
export async function apiFetch<T = unknown>(
  url: string,
  init: RequestInit & { json?: unknown; timeoutMs?: number } = {}
): Promise<{ ok: true; status: number; data: T } | ApiFailure> {
  const { json, timeoutMs = 20_000, headers, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...rest,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "X-Requested-With": "uie",
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(headers as Record<string, string> | undefined)
      },
      ...(json !== undefined ? { body: JSON.stringify(json) } : {})
    });
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      const body = (data ?? {}) as { code?: string; method?: string; message?: string; fields?: Record<string, string[]> };
      // A sensitive admin action needs a fresh Telegram confirmation: remember what we were doing,
      // send the admin through Telegram, and replay it automatically when they come back.
      if (res.status === 401 && body.code === "reauth_required" && body.method === "telegram") {
        try {
          sessionStorage.setItem(
            "uim_pending_action",
            JSON.stringify({ url, method: (init.method as string) || "POST", json, at: Date.now() })
          );
        } catch {
          /* storage disabled: the admin can simply press the button again after confirming */
        }
        window.location.href = `/api/telegram/start?next=${encodeURIComponent(location.pathname + location.search)}`;
        return { ok: false, status: 401, code: body.code, message: "أكّد بتليجرام لإتمام العملية." };
      }
      return {
        ok: false,
        status: res.status,
        code: body.code,
        message: body.message || defaultMessage(res.status),
        fields: body.fields,
        data
      };
    }
    return { ok: true, status: res.status, data: (data ?? {}) as T };
  } catch (err) {
    const aborted = (err as Error)?.name === "AbortError";
    return { ok: false, status: 0, code: aborted ? "timeout" : "network", message: aborted ? "انتهت مهلة الانتظار. أعد المحاولة." : NETWORK_MESSAGE };
  } finally {
    clearTimeout(timer);
  }
}

function defaultMessage(status: number): string {
  if (status === 401) return "انتهت الجلسة. أعد تحميل الصفحة ثم سجّل الدخول من جديد.";
  if (status === 403) return "هذا الإجراء غير مسموح من حسابك.";
  if (status === 404) return "لم نجد هذا العنصر.";
  if (status === 429) return "محاولات كثيرة في وقت قصير. انتظر قليلاً ثم أعد المحاولة.";
  if (status === 503) return "الخدمة متوقفة مؤقتاً. أعد المحاولة بعد قليل.";
  return "حدث خطأ غير متوقع. أعد المحاولة.";
}
