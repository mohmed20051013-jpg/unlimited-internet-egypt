/**
 * DEMO DATA ONLY — never for production.
 *
 * Creates fake participations so the card, gallery and statistics pages have
 * something to show while developing. Production must start with an empty
 * votes table; the only seeding a deployment runs is `npm run db:seed`
 * (reference data: governorates, categories, admin roles).
 *
 * Two independent guards: it refuses to run under NODE_ENV=production, and it
 * refuses to run at all unless DEMO_SEED=1 is set explicitly.
 */
function assertDemoAllowed() {
  if (process.env.NODE_ENV === "production" || process.env.DEMO_SEED !== "1") {
    console.error(
      "رفض التشغيل: هذا سكربت بيانات تجريبية فقط.\n" +
        "Refusing to run: demo seed creates fake votes and is not a deployment step.\n" +
        "For development, run it explicitly: DEMO_SEED=1 npx tsx scripts/seed/demo.ts"
    );
    process.exit(1);
  }
}

import { PrismaClient } from "@prisma/client";
import { randomBytes, createHmac } from "node:crypto";
const prisma = new PrismaClient();
const secret = process.env.DEDUPE_HMAC_SECRET!;
const hmac = (s: string) => createHmac("sha256", secret).update(s).digest("hex");
const tok = () => randomBytes(24).toString("base64url");

async function main() {
assertDemoAllowed();
const govs = (await prisma.governorate.findMany()).map(g => g.slug);
const cats = (await prisma.category.findMany()).map(c => c.slug);
const govMap = new Map((await prisma.governorate.findMany()).map(g => [g.slug, g.id]));
const catMap = new Map((await prisma.category.findMany()).map(c => [c.slug, c.id]));

// weighted realistic distribution
const govWeights: [string, number][] = [["cairo",22],["giza",14],["alexandria",11],["dakahlia",7],["sharqia",6],["qalyubia",5],["gharbia",4],["monufia",4],["beheira",4],["port-said",3],["suez",3],["ismailia",3],["asyut",3],["sohag",3],["minya",2],["luxor",2],["aswan",2],["faiyum",2],["beni-suef",2],["qena",2],["kafr-el-sheikh",2],["damietta",2],["red-sea",1],["matrouh",1],["north-sinai",1],["south-sinai",1],["new-valley",1]];
const catWeights: [string, number][] = [["remote-dev",26],["student-researcher",22],["household",20],["creator",14],["business-owner",11],["other",7]];
const problems = [["QUOTA_EXHAUSTED_EARLY",38],["EXTRA_PACKAGE_COST",24],["UNFAIR_PRICING",16],["DEMAND_UNLIMITED",14],["OTHER",8]] as const;
const renewals = [["ONE",14],["TWO",21],["THREE",27],["FOUR",21],["FIVE_PLUS",17]] as const;
const stances = [["SUPPORT",71],["OPPOSE",12],["UNSURE",17]] as const;

function pick<T extends string>(w: readonly (readonly [T, number])[]): T {
  const total = w.reduce((s, x) => s + x[1], 0);
  let r = Math.random() * total;
  for (const [k, n] of w) { if ((r -= n) <= 0) return k; }
  return w[0][0];
}
const names = ["محمود ع.","سارة ح.","أحمد م.","نورا س.","كريم ف.","ياسمين ط.","عمر ب.","هبة ر.","مصطفى ك.","دعاء ن.","أيمن ص.","منى ج.","طارق ل.","شيماء و.","إسلام ق.","رنا م.","حسام د.","فاطمة أ.","يوسف ه.","مريم ز.","بسام ع.","ندا ي.","خالد ش.","سلمى ب."];
const N = 118;
let made = 0;
for (let i = 0; i < N; i++) {
  const gov = pick(govWeights as any);
  const cat = pick(catWeights as any);
  const daysAgo = Math.floor(Math.random() * 11);
  const created = new Date(Date.now() - daysAgo * 86400000 - Math.floor(Math.random() * 82800000));
  const withName = Math.random() < 0.42;
  const name = withName ? names[Math.floor(Math.random() * names.length)] : null;
  const status = Math.random() < 0.08 ? "UNDER_REVIEW" : (Math.random() < 0.18 ? "VERIFIED" : "AUTO_VERIFIED");
  const dedupe = hmac(tok());
  try {
    const p = await prisma.anonymousParticipant.create({ data: { dedupeHash: dedupe, createdAt: created } });
    await prisma.vote.create({
      data: {
        participantId: p.id,
        governorateId: govMap.get(gov)!,
        categoryId: catMap.get(cat)!,
        problems: [pick(problems) as any],
        renewals: pick(renewals) as any,
        stance: pick(stances) as any,
        displayName: name,
        showNameInGallery: !!name && Math.random() < 0.6,
        consentVersion: "2026-12-01",
        status: status as any,
        riskScore: status === "UNDER_REVIEW" ? 60 : 0,
        riskFlags: status === "UNDER_REVIEW" ? ["filled_too_fast"] : [],
        idempotencyKey: randomBytes(16).toString("hex"),
        createdAt: created,
        card: { create: { publicToken: tok(), createdAt: created } },
        verifications: { create: { method: "TURNSTILE", result: "PASSED", createdAt: created } }
      }
    });
    made++;
  } catch (e) { console.error("skip", (e as Error).message); }
}
const counts = await prisma.vote.groupBy({ by: ["status"], _count: { _all: true } });
console.log("created", made, counts);
await prisma.$disconnect();
}
main().catch(e => { console.error(e); process.exit(1); });
