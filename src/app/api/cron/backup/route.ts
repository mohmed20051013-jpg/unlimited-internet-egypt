import "@/lib/redis-env";
import { NextResponse } from "next/server";
import { gzipSync, gunzipSync } from "node:zlib";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KEEP = 30;
const INDEX_KEY = "uim:backup:index";
const PREFIX = "uim:backup:";

const url = () => process.env.UPSTASH_REDIS_REST_URL || "";
const token = () => process.env.UPSTASH_REDIS_REST_TOKEN || "";

async function rest(commands: (string | number)[][]) {
  const res = await fetch(`${url()}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store"
  });
  if (!res.ok) throw new Error(`redis http ${res.status}`);
  const out = (await res.json()) as { result?: unknown; error?: string }[];
  return out.map((o) => {
    if (o.error) throw new Error(o.error);
    return o.result;
  });
}

/** Tables in a restore-safe order (parents before children). */
const TABLES = [
  "admin_roles",
  "governorates",
  "categories",
  "system_settings",
  "anonymous_participants",
  "votes",
  "vote_verifications",
  "verification_tokens",
  "public_cards",
  "phone_challenges",
  "security_events",
  "admin_users",
  "admin_sessions",
  "audit_logs",
  "aggregated_statistics",
  "background_jobs"
] as const;

async function dump() {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows = await prisma.$queryRawUnsafe<{ rows: unknown[] | null }[]>(`SELECT jsonb_agg(x) AS rows FROM (SELECT * FROM "${t}") x`);
    data[t] = rows[0]?.rows ?? [];
  }
  const payload = { version: 1, createdAt: new Date().toISOString(), tables: data };
  const gz = gzipSync(Buffer.from(JSON.stringify(payload)), { level: 9 });
  return { payload, gz, bytes: gz.byteLength, rows: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])) };
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  const auth = req.headers.get("authorization") || "";
  if (!secret || auth !== `Bearer ${secret}`) return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401 });
  if (!url() || !token()) return NextResponse.json({ ok: false, code: "redis_not_configured" }, { status: 503 });

  const u = new URL(req.url);
  const list = u.searchParams.get("list");
  const key = u.searchParams.get("key");

  if (list) {
    const [raw] = await rest([["GET", INDEX_KEY]]);
    return NextResponse.json({ ok: true, backups: typeof raw === "string" ? JSON.parse(raw) : [] });
  }
  if (key) {
    if (!key.startsWith(PREFIX)) return NextResponse.json({ ok: false, code: "bad_key" }, { status: 400 });
    const [raw] = await rest([["GET", key]]);
    if (typeof raw !== "string") return NextResponse.json({ ok: false, code: "not_found" }, { status: 404 });
    const json = gunzipSync(Buffer.from(raw, "base64")).toString("utf8");
    return new NextResponse(json, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${key.replace(PREFIX, "")}.json"`, "Cache-Control": "no-store" } });
  }

  const { gz, bytes, rows, payload } = await dump();
  const stamp = payload.createdAt.replace(/[:.]/g, "-");
  const backupKey = `${PREFIX}${stamp}`;
  const [rawIndex] = await rest([["GET", INDEX_KEY]]);
  const index: string[] = typeof rawIndex === "string" ? JSON.parse(rawIndex) : [];
  const next = [backupKey, ...index.filter((k) => k !== backupKey)];
  const dropped = next.slice(KEEP);
  const kept = next.slice(0, KEEP);

  await rest([["SET", backupKey, gz.toString("base64")], ["SET", INDEX_KEY, JSON.stringify(kept)], ...dropped.map((k) => ["DEL", k])]);

  return NextResponse.json({ ok: true, key: backupKey, bytes, rows, kept: kept.length, dropped: dropped.length });
}
