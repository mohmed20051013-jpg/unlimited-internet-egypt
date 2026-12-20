import { apiError, json, limitOr429 } from "@/lib/security/request";
import { getStats, isGovernorateSlug } from "@/lib/services/stats";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = await limitOr429(req, "stats");
  if (limited) return limited;
  const gov = new URL(req.url).searchParams.get("governorate") || "all";
  if (gov !== "all" && !isGovernorateSlug(gov)) return apiError("bad_scope", "محافظة غير معروفة", 400);
  try {
    // Edge/CDN may cache for 5 s; Redis cache refreshes every 10 s.
    return json(await getStats(gov), 200, { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=10" });
  } catch (err) {
    console.error("[stats] failed", (err as Error).message);
    return apiError("server_error", "تعذر تحميل الإحصائيات حالياً", 500);
  }
}
