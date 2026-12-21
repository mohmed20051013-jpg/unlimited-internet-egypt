import { getCardImage } from "@/lib/services/card-image-store";

export const dynamic = "force-dynamic";

/** Serves the stored card PNG (the bot sends this URL to Telegram). */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const b64 = await getCardImage(token);
  if (!b64) return new Response("not found", { status: 404 });
  const bytes = Buffer.from(b64, "base64");
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=60" }
  });
}
