import "@/lib/redis-env";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { prisma } from "@/lib/db/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Upstash rejects a value over ~1 MB, so the snapshot is split into parts well below that. */
const PART_BYTES = 600 * 1024;
const KEEP = 30;
const INDEX_KEY = "uim:backup:index";
const ERROR_KEY = "uim:backup:last-error";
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

/** Parents before children, so a restore can insert in this order. */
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

async function snapshot() {
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) {
    const rows = await prisma.$queryRawUnsafe<{ rows: unknown[] | null }[]>(`SELECT jsonb_agg(x) AS rows FROM (SELECT * FROM "${t}") x`);
    data[t] = rows[0]?.rows ?? [];
  }
  const payload = { version: 2, createdAt: new Date().toISOString(), tables: data };
  const gz = gzipSync(Buffer.from(JSON.stringify(payload)), { level: 9 });
  return { payload, gz, rows: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])) };
}

async function runBackup() {
  const { payload, gz, rows } = await snapshot();
  const stamp = payload.createdAt.replace(/[:.]/g, "-");
  const manifestKey = `${PREFIX}${stamp}:manifest`;
  const parts: string[] = [];
  const writes: (string | number)[][] = [];

  for (let i = 0, n = 0; i < gz.length; i += PART_BYTES, n += 1) {
    const chunk = gz.subarray(i, i + PART_BYTES).toString("base64");
    if (chunk.length > 900 * 1024) throw new Error(`part ${n} is ${chunk.length} bytes after base64, over the 900 KB limit`);
    const key = `${PREFIX}${stamp}:part:${String(n).padStart(4, "0")}`;
    parts.push(key);
    writes.push(["SET", key, chunk]);
  }

  const manifest = {
    version: 2,
    createdAt: payload.createdAt,
    parts: parts.length,
    partKeys: parts,
    bytesGzip: gz.length,
    sha256: createHash("sha256").update(gz).digest("hex"),
    rows
  };
  writes.push(["SET", manifestKey, JSON.stringify(manifest)]);

  const [rawIndex] = await rest([["GET", INDEX_KEY]]);
  const index: string[] = typeof rawIndex === "string" ? JSON.parse(rawIndex) : [];
  const next = [manifestKey, ...index.filter((k) => k !== manifestKey)];
  const dropped = next.slice(KEEP);
  const kept = next.slice(0, KEEP);
  writes.push(["SET", INDEX_KEY, JSON.stringify(kept)]);
  for (const m of dropped) {
    const [raw] = await rest([["GET", m]]);
    if (typeof raw === "string") {
      const old = JSON.parse(raw) as { partKeys?: string[] };
      for (const k of old.partKeys ?? []) writes.push(["DEL", k]);
    }
    writes.push(["DEL", m]);
  }

  await rest(writes);
  return { key: manifestKey, parts: parts.length, bytesGzip: gz.length, rows, kept: kept.length, dropped: dropped.length };
}

async function loadSnapshot(manifestKey: string): Promise<{ manifest: Record<string, unknown>; json: string }> {
  const [raw] = await rest([["GET", manifestKey]]);
  if (typeof raw !== "string") throw Object.assign(new Error("manifest_not_found"), { status: 404 });
  const manifest = JSON.parse(raw) as { partKeys?: string[]; sha256?: string };
  const keys = manifest.partKeys ?? [];
  if (!keys.length) throw Object.assign(new Error("manifest_has_no_parts"), { status: 422 });
  const results = await rest(keys.map((k) => ["GET", k]));
  const buffers = results.map((r, i) => {
    if (typeof r !== "string") throw Object.assign(new Error(`part_missing:${keys[i]}`), { status: 422 });
    return Buffer.from(r, "base64");
  });
  const gz = Buffer.concat(buffers);
  const digest = createHash("sha256").update(gz).digest("hex");
  if (manifest.sha256 && digest !== manifest.sha256) throw Object.assign(new Error("checksum_mismatch"), { status: 422 });
  return { manifest, json: gunzipSync(gz).toString("utf8") };
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET || "";
  if (!secret || (req.headers.get("authorization") || "") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false, code: "unauthorized" }, { status: 401 });
  }
  if (!url() || !token()) return NextResponse.json({ ok: false, code: "redis_not_configured" }, { status: 503 });

  const u = new URL(req.url);
  const list = u.searchParams.get("list");
  const key = u.searchParams.get("key");
  const status = u.searchParams.get("status");
  const del = u.searchParams.get("delete");

  try {
    if (status) {
      const [rawIndex, rawErr] = await rest([["GET", INDEX_KEY], ["GET", ERROR_KEY]]);
      return NextResponse.json({
        ok: true,
        backups: typeof rawIndex === "string" ? JSON.parse(rawIndex) : [],
        lastError: typeof rawErr === "string" ? JSON.parse(rawErr) : null
      });
    }
    if (list) {
      const [raw] = await rest([["GET", INDEX_KEY]]);
      return NextResponse.json({ ok: true, backups: typeof raw === "string" ? JSON.parse(raw) : [] });
    }
    if (key) {
      if (!key.startsWith(PREFIX)) return NextResponse.json({ ok: false, code: "bad_key" }, { status: 400 });
      const { manifest, json } = await loadSnapshot(key);
      if (u.searchParams.get("assemble") === "1") {
        return new NextResponse(json, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      }
      return NextResponse.json({ ok: true, manifest });
    }
    if (del) {
      // Removing a snapshot (its manifest and every part) and dropping it from the index.
      if (!del.startsWith(PREFIX)) return NextResponse.json({ ok: false, code: "bad_key" }, { status: 400 });
      const [rawManifest, rawIndex] = await rest([["GET", del], ["GET", INDEX_KEY]]);
      const cmds: (string | number)[][] = [["DEL", del]];
      let parts = 0;
      if (typeof rawManifest === "string") {
        try {
          const old = JSON.parse(rawManifest) as { partKeys?: string[]; parts?: number };
          parts = old.parts ?? 0;
          for (const k of old.partKeys ?? []) cmds.push(["DEL", k]);
        } catch {
          /* legacy single-key snapshot: nothing to fan out */
        }
      }
      const index: string[] = typeof rawIndex === "string" ? JSON.parse(rawIndex) : [];
      cmds.push(["SET", INDEX_KEY, JSON.stringify(index.filter((k) => k !== del))]);
      await rest(cmds);
      return NextResponse.json({ ok: true, deleted: del, parts });
    }
    const result = await runBackup();
    // A good run clears the previous failure so ?status=1 only ever shows a failure that still matters.
    await rest([["DEL", ERROR_KEY]]).catch(() => undefined);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const e = err as Error & { status?: number };
    const message = e.message || "backup_failed";
    // Never fail silently: the failure is stored and visible through ?status=1 as well as in the 500 body.
    await rest([["SET", ERROR_KEY, JSON.stringify({ at: new Date().toISOString(), message }), "EX", 60 * 60 * 24 * 30]]).catch(() => undefined);
    console.error("[backup] failed", message);
    return NextResponse.json({ ok: false, code: "backup_failed", message }, { status: e.status ?? 500 });
  }
}
