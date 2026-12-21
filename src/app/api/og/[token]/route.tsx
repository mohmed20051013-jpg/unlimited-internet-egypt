import { readFile } from "node:fs/promises";
import path from "node:path";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Social preview image for a shared card link.
 *
 * The previous version rendered the card with next/og (Satori), which does not apply Arabic
 * glyph shaping: the output showed disconnected letters and was unreadable. It also fetched a
 * webfont from Google at request time, so the image failed whenever that host was unreachable.
 *
 * Until a shaping pipeline is in place we serve the static branded image (1200x630). The link's
 * title/description carry the card text, which social platforms render with correct Arabic.
 */
let cached: Buffer | null = null;

export async function GET() {
  if (!cached) cached = await readFile(path.join(process.cwd(), "public", "brand", "og-default-v2.png"));
  return new Response(new Uint8Array(cached), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, immutable" }
  });
}
