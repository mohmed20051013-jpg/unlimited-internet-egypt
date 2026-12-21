import type { Metadata } from "next";
import { prisma } from "@/lib/db/prisma";
import { VoteWizard } from "@/components/voting/VoteWizard";
import { CATEGORIES, GOVERNORATES } from "@/lib/constants";
import { getFlags } from "@/lib/cache/flags";
import { cookies } from "next/headers";
import { env, telegramEnabled } from "@/lib/env";
import { readTelegramBinding, TELEGRAM_BINDING_COOKIE } from "@/lib/telegram";
import { findVoteForVisitor } from "@/lib/services/vote";
import { AlreadyVoted } from "@/components/voting/AlreadyVoted";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "شارك في الاستطلاع", description: "خمسة أسئلة قصيرة عن تجربتك مع الباقات المحدودة في مصر، وبطاقة مشاركة برقم تسلسلي يمكن التحقق منه.", path: "/vote" });export const dynamic = "force-dynamic";

export default async function VotePage() {
  const flags = await getFlags();
  if (!flags.votingOpen) {
    return (
      <section className="container-page py-20">
        <div className="card mx-auto max-w-xl card-pad text-center">
          <h1 className="h2">استقبال المشاركات متوقف مؤقتاً</h1>
          <p className="mt-3 text-[15px] leading-7 text-ink-muted">سنعاود استقبال المشاركات قريباً. يمكنك في الأثناء الاطلاع على الإحصائيات المنشورة.</p>
          <a href="/statistics" className="btn-secondary mt-6">عرض الإحصائيات</a>
        </div>
      </section>
    );
  }

  // Read the participation from the server, not from a client cookie: clearing cookies must not
  // make the page look unvoted, and a Telegram-bound visitor is matched by account.
  const jar = await cookies();
  const tgBound = telegramEnabled() ? readTelegramBinding(env().FORM_SIGNING_SECRET, jar.get(TELEGRAM_BINDING_COOKIE)?.value) : { ok: false as const };
  const existing = await findVoteForVisitor({
    participantToken: jar.get("uim_pid")?.value ?? null,
    telegramId: tgBound.ok ? tgBound.id : null
  });

  let governorates = GOVERNORATES.map((g) => ({ slug: g.slug, nameAr: g.nameAr }));
  let categories = CATEGORIES.map((c) => ({ slug: c.slug, nameAr: c.nameAr }));
  try {
    const [g, c] = await Promise.all([
      prisma.governorate.findMany({ where: { active: true }, select: { slug: true, nameAr: true }, orderBy: { id: "asc" } }),
      prisma.category.findMany({ where: { active: true }, select: { slug: true, nameAr: true }, orderBy: { sortOrder: "asc" } })
    ]);
    if (g.length) governorates = g;
    if (c.length) categories = c;
  } catch (e) {
    console.error("[vote page] using built-in option lists", (e as Error).message);
  }

  return (
    <section className="container-page py-8 sm:py-12">
      <div className="mx-auto mb-7 max-w-2xl text-center">
        <p className="eyebrow">استطلاع مواطن</p>
        <h1 className="h2 mt-2">شارك في الاستطلاع</h1>
        <p className="mt-2 text-[15px] leading-7 text-ink-muted">ثلاث خطوات قصيرة. لا تسجيل ولا حساب، وتحصل في النهاية على بطاقة مشاركتك.</p>
      </div>
      {existing ? (
        <AlreadyVoted vote={existing} />
      ) : (
        <VoteWizard governorates={governorates} categories={categories} />
      )}
    </section>
  );
}
