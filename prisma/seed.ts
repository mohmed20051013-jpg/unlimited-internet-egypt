/**
 * Seeds REFERENCE data only: 27 governorates, categories, admin roles.
 * It never creates votes or statistics. Idempotent: safe to run repeatedly.
 */
import { PrismaClient } from "@prisma/client";
import { ADMIN_ROLES, CATEGORIES, GOVERNORATES } from "../src/lib/constants";

const prisma = new PrismaClient();

async function main() {
  for (const [i, g] of GOVERNORATES.entries()) {
    await prisma.governorate.upsert({ where: { slug: g.slug }, create: { id: i + 1, slug: g.slug, nameAr: g.nameAr }, update: { nameAr: g.nameAr } });
  }
  for (const [i, c] of CATEGORIES.entries()) {
    await prisma.category.upsert({ where: { slug: c.slug }, create: { slug: c.slug, nameAr: c.nameAr, sortOrder: i }, update: { nameAr: c.nameAr, sortOrder: i } });
  }
  for (const r of ADMIN_ROLES) {
    await prisma.adminRole.upsert({ where: { key: r.key }, create: r, update: { nameAr: r.nameAr } });
  }
  await prisma.systemSetting.upsert({ where: { key: "flags" }, create: { key: "flags", value: { votingOpen: true, maintenance: false, quarantine: false } }, update: {} });
  console.log(`seeded: ${GOVERNORATES.length} governorates, ${CATEGORIES.length} categories, ${ADMIN_ROLES.length} roles`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
