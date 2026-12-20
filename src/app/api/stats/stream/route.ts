import { getStats } from "@/lib/services/stats";
import { limitOr429 } from "@/lib/security/request";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const PUSH_EVERY_MS = 10_000;
const MAX_LIFETIME_MS = 5 * 60_000; // client (EventSource) reconnects automatically

/** Server-Sent Events: pushes the cached payload every 10 s. Reads Redis, never the votes table. */
export async function GET(req: Request) {
  const limited = await limitOr429(req, "stats");
  if (limited) return limited;

  const enc = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let closer: ReturnType<typeof setTimeout> | undefined;

  const stream = new ReadableStream({
    async start(controller) {
      const send = async () => {
        try {
          controller.enqueue(enc.encode(`event: stats\ndata: ${JSON.stringify(await getStats("all"))}\n\n`));
        } catch {
          controller.enqueue(enc.encode(`event: error\ndata: {}\n\n`));
        }
      };
      controller.enqueue(enc.encode("retry: 10000\n\n"));
      await send();
      timer = setInterval(send, PUSH_EVERY_MS);
      closer = setTimeout(() => {
        clearInterval(timer);
        try { controller.close(); } catch {}
      }, MAX_LIFETIME_MS);
      req.signal.addEventListener("abort", () => {
        clearInterval(timer);
        clearTimeout(closer);
        try { controller.close(); } catch {}
      });
    },
    cancel() {
      clearInterval(timer);
      clearTimeout(closer);
    }
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" }
  });
}
