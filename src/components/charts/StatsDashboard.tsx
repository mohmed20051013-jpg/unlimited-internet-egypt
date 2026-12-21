"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EgyptMap } from "./EgyptMap";
import { BarList, ColumnChart, Donut, fmtNum } from "./Charts";
import { Tabs, type TabDef } from "../ui/Tabs";
import { isTabId, type TabId } from "@/lib/stats-tabs";
import type { Slice, StatsPayload } from "@/lib/analytics/compute";
import {
  CATEGORIES,
  PROBLEM_LABELS,
  RENEWAL_LABELS,
  STANCE_LABELS,
  governorateName,
  type ProblemKey,
  type RenewalKey,
  type StanceKey
} from "@/lib/constants";

const DONUT_COLORS = ["#2DD4BF", "#0D9488", "#5EEAD4", "#0F766E", "#99F6E4", "#C9A54A"];
const catName = (k: string) => CATEGORIES.find((c) => c.slug === k)?.nameAr ?? k;

function Kpi({ label, value, note, tone = "default" }: { label: string; value: string; note?: string; tone?: "default" | "accent" }) {
  return (
    <div className="kpi">
      <p className="kpi-label">{label}</p>
      <p className={`tnum font-display text-[1.6rem] font-bold leading-tight ${tone === "accent" ? "text-teal-300" : "text-ink"}`}>{value}</p>
      {note && <p className="kpi-note">{note}</p>}
    </div>
  );
}

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card card-pad">
      <h3 className="text-sm font-semibold text-ink">{title}</h3>
      {sub && <p className="mb-4 mt-1 text-[11px] leading-5 text-ink-faint">{sub}</p>}
      <div className={sub ? "" : "mt-4"}>{children}</div>
    </section>
  );
}

export function StatsDashboard({ initial, initialTab }: { initial: StatsPayload; initialTab: TabId }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [tab, setTab] = useState<TabId>(initialTab);
  const [live, setLive] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [detail, setDetail] = useState<StatsPayload | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // The tab lives in the URL so a shared link opens the same section.
  const selectTab = useCallback(
    (id: string) => {
      if (!isTabId(id)) return;
      setTab(id);
      const url = new URL(window.location.href);
      url.searchParams.set("tab", id);
      router.replace(`${url.pathname}?${url.searchParams.toString()}`, { scroll: false });
    },
    [router]
  );

  useEffect(() => {
    setMounted(true);
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let closed = false;

    const startPolling = () => {
      if (pollRef.current) return;
      pollRef.current = setInterval(() => {
        fetch("/api/stats", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: StatsPayload | null) => d && setS(d))
          .catch(() => undefined);
      }, 15_000);
    };

    const connect = () => {
      if (closed || typeof EventSource === "undefined") return startPolling();
      es = new EventSource("/api/stats/stream");
      es.addEventListener("stats", (e) => {
        try {
          setS(JSON.parse((e as MessageEvent).data) as StatsPayload);
          setLive(true);
        } catch {
          /* ignore a malformed frame */
        }
      });
      es.onerror = () => {
        setLive(false);
        startPolling();
        es?.close();
        retry = setTimeout(connect, 60_000);
      };
    };

    connect();
    return () => {
      closed = true;
      es?.close();
      if (retry) clearTimeout(retry);
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = null;
    };
  }, []);

  const loadDetail = useCallback((slug: string) => {
    setDetail(null);
    setDetailError(null);
    fetch(`/api/stats?governorate=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return (await r.json()) as StatsPayload;
      })
      .then(setDetail)
      .catch(() => setDetailError("تعذر تحميل أرقام هذه المحافظة. أعد المحاولة."));
  }, []);

  useEffect(() => {
    if (!sel) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    loadDetail(sel);
  }, [sel, loadDetail]);

  const t = s.totals;
  const empty = t.counted === 0;
  const renewals = s.byRenewals.map((r) => ({ ...r, name: RENEWAL_LABELS[r.key as RenewalKey] }));
  const topGov = useMemo(() => [...s.byGovernorate].filter((g) => g.count > 0).sort((a, b) => b.count - a.count).slice(0, 8), [s.byGovernorate]);
  const updated = mounted
    ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", { timeStyle: "short", dateStyle: "medium", timeZone: "Africa/Cairo" }).format(new Date(s.updatedAt))
    : "…";

  const sampleLine = `من ${fmtNum(s.sampleSize)} مشاركة محتسبة`;
  /** Under ten counted rows a percentage is noise, not a finding: show the count instead of a big number. */
  const smallSample = s.sampleSize < 10;
  const pctValue = (pct: number | null) => (pct === null || smallSample ? "—" : `${fmtNum(pct, 1)}%`);
  const pctNote = (extra?: string) => (smallSample ? `العينة صغيرة: ${fmtNum(s.sampleSize)} مشاركة${extra ? ` — ${extra}` : ""}` : `${sampleLine}${extra ? ` (${extra})` : ""}`);

  const tabs: TabDef[] = [
    {
      id: "overview",
      label: "نظرة عامة",
      panel: empty ? (
        <EmptyCard />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="المشاركات المحتسبة" value={fmtNum(t.counted)} note="حجم العيّنة التي تُحسب منها كل نسبة" tone="accent" />
            <Kpi label="موثّقة عبر تيليجرام" value={fmtNum(t.telegramVerified)} note="من المشاركات المحتسبة" />
            <Kpi label="غير موثّقة (بدون تيليجرام)" value={fmtNum(t.telegramUnverified)} note="من المشاركات المحتسبة" />
            <Kpi
              label="متوسط مرات التجديد"
              value={smallSample || s.kpis.avgRenewals === null ? "—" : fmtNum(s.kpis.avgRenewals, 2)}
              note={smallSample ? `العينة صغيرة: ${fmtNum(s.sampleSize)} مشاركة` : s.kpis.avgRenewalsIsLowerBound ? "حدّ أدنى: «5 أو أكثر» محسوبة 5" : "شهرياً، من الإجابات الفعلية"}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Kpi label="تأييد إلغاء الباقات المحدودة" value={pctValue(s.kpis.supportPct)} note={pctNote()} />
            <Kpi label={PROBLEM_LABELS.QUOTA_EXHAUSTED_EARLY} value={pctValue(s.kpis.exhaustedEarlyPct)} note={pctNote("اختاروها من ضمن المشاكل")} />
          </div>
          {s.smallSample && (
            <div className="rounded-xl border border-warn-border bg-warn-bg px-4 py-3 text-[13px] leading-6 text-warn">
              العيّنة صغيرة (أقل من 100 مشاركة محتسبة). النسب تصف هؤلاء المشاركين فقط، ولا تصلح كتقدير لعموم المستخدمين.
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button className="btn-secondary btn-sm" onClick={() => selectTab("map")}>خريطة المحافظات</button>
            <button className="btn-ghost btn-sm" onClick={() => selectTab("problems")}>المشاكل والموقف</button>
            <button className="btn-ghost btn-sm" onClick={() => selectTab("categories")}>الفئات والتجديد</button>
          </div>
        </div>
      )
    },
    {
      id: "map",
      label: "المحافظات",
      panel: empty ? (
        <EmptyCard />
      ) : (
        <div className="space-y-4">
          <section className="card card-pad">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-ink">خريطة المحافظات</h3>
                <p className="mt-1 text-[11px] leading-5 text-ink-faint">اضغط على محافظة لعرض تفاصيلها. المحافظات بلا بيانات تظهر بلا لون ولا يُختلق لها رقم.</p>
              </div>
              <span className="badge-neutral">{fmtNum(s.byGovernorate.filter((g) => g.count > 0).length)} من 27 محافظة</span>
            </div>
            <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr] lg:items-start">
              <EgyptMap data={s.byGovernorate} selected={sel} onSelect={setSel} />
              <div aria-live="polite" className="min-h-[170px] rounded-xl border border-subtle bg-navy-900/50 p-4">
                {!sel ? (
                  <p className="text-[13px] leading-6 text-ink-muted">اختر محافظة من الخريطة أو من الجدول لعرض عدد المشاركات ونسبها.</p>
                ) : !detail && !detailError ? (
                  <p className="text-[13px] text-ink-muted">جارٍ التحميل…</p>
                ) : detailError ? (
                  <div className="space-y-3">
                    <p className="text-[13px] text-danger">{detailError}</p>
                    <button className="btn-secondary btn-sm" onClick={() => loadDetail(sel)}>إعادة المحاولة</button>
                  </div>
                ) : detail ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-display text-lg font-bold text-ink">{governorateName(sel)}</h4>
                      <button className="btn-ghost btn-sm !min-h-0 !px-2 !py-1" onClick={() => setSel(null)} aria-label="إغلاق التفاصيل">إغلاق</button>
                    </div>
                    {detail.totals.counted === 0 ? (
                      <p className="text-[13px] leading-6 text-ink-muted">لا توجد مشاركات محتسبة من هذه المحافظة حتى الآن.</p>
                    ) : (
                      <>
                        <dl className="grid grid-cols-2 gap-3 text-[13px]">
                          <div><dt className="text-ink-faint">المشاركات</dt><dd className="tnum text-lg font-bold text-ink">{fmtNum(detail.totals.counted)}</dd></div>
                          <div><dt className="text-ink-faint">متوسط التجديد</dt><dd className="tnum text-lg font-bold text-ink">{fmtNum(detail.kpis.avgRenewals, 2)}</dd></div>
                          <div><dt className="text-ink-faint">تأييد الإلغاء</dt><dd className="tnum text-lg font-bold text-ink">{detail.kpis.supportPct === null ? "—" : `${fmtNum(detail.kpis.supportPct, 1)}%`}</dd></div>
                          <div><dt className="text-ink-faint">{PROBLEM_LABELS.QUOTA_EXHAUSTED_EARLY}</dt><dd className="tnum text-lg font-bold text-ink">{detail.kpis.exhaustedEarlyPct === null ? "—" : `${fmtNum(detail.kpis.exhaustedEarlyPct, 1)}%`}</dd></div>
                        </dl>
                        <p className="text-[11px] leading-5 text-ink-faint">كل نسبة محسوبة من {fmtNum(detail.sampleSize)} مشاركة في هذه المحافظة.</p>
                        {detail.smallSample && <p className="text-[11px] leading-5 text-warn">عيّنة صغيرة: اقرأ الأرقام كوصف لهذه المشاركات فقط.</p>}
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            </div>
          </section>
          <Section title="أعلى المحافظات مشاركة" sub={`أعلى 8 محافظات ${sampleLine}`}>
            <BarList data={topGov} label={governorateName} emptyText="لا توجد مشاركات محتسبة بعد" />
          </Section>
        </div>
      )
    },
    {
      id: "problems",
      label: "المشاكل والموقف",
      panel: empty ? (
        <EmptyCard />
      ) : (
        <div className="space-y-4">
          <Section
            title="المشاكل والمطالب"
            sub={`نسبة كل مشكلة من عدد المشاركين ${sampleLine} — كل مشارك يقدر يختار أكتر من مشكلة، فمجموع النسب ممكن يعدي 100%`}
          >
            <BarList data={s.byProblem} label={(k) => PROBLEM_LABELS[k as ProblemKey]} emptyText="لا توجد مشاركات محتسبة بعد" />
          </Section>
          <Section title="الموقف من إلغاء الباقات" sub={`نسبة كل موقف ${sampleLine}`}>
            <Donut data={s.byStance} label={(k) => STANCE_LABELS[k as StanceKey]} colors={["#2DD4BF", "#F26D6D", "#C9A54A"]} />
          </Section>
        </div>
      )
    },
    {
      id: "categories",
      label: "الفئات والتجديد",
      panel: empty ? (
        <EmptyCard />
      ) : (
        <div className="space-y-4">
          <Section title="الفئات الأكثر تضرراً" sub={`عدد المشاركات ونسبتها ${sampleLine}`}>
            <BarList data={s.byCategory} label={catName} />
          </Section>
          <Section title="عدد مرات تجديد الباقة شهرياً" sub={sampleLine}>
            <ColumnChart data={renewals} label={(k) => RENEWAL_LABELS[k as RenewalKey]} />
          </Section>
        </div>
      )
    },
    {
      id: "about",
      label: "عن الأرقام",
      panel: (
        <div className="space-y-4">
          <Section title="ما الذي يُحتسب وما الذي يُستبعد">
            <dl className="grid grid-cols-2 gap-3 text-[13px] sm:grid-cols-4">
              {[
                ["إجمالي الصفوف", t.all],
                ["المحتسبة", t.counted],
                ["قيد المراجعة", t.underReview],
                ["مرفوضة", t.rejected]
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <dt className="text-ink-faint">{label}</dt>
                  <dd className="tnum font-semibold text-ink">{fmtNum(Number(value))}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[12px] leading-6 text-ink-muted">
              الأرقام المنشورة تُحسب من الصفوف التي حالتها «اجتازت التحقق الآلي» أو «موثّقة عبر تيليجرام» أو «مستلمة بانتظار الفحص».
              الصفوف قيد المراجعة والمرفوضة مستبعدة تماماً.
            </p>
          </Section>
          <Section title="حدود هذه الأرقام">
            <ul className="space-y-2 text-[12px] leading-6 text-ink-muted">
              <li>• ليست عيّنة عشوائية ولا استطلاع رأي علمي: من يصل إلى الموقع ويشارك ليس ممثلاً لكل المستخدمين.</li>
              <li>• لا نعرض «عدد أشخاص فريدين»: النظام يعرف معرّفات متصفحات مستعارة، لا هويات أشخاص.</li>
              <li>• حجم العيّنة مذكور بجوار كل نسبة، ويتحدث تلقائياً مع وصول مشاركات جديدة.</li>
              <li>• لا تُجمع الأعمار، لذلك لا توجد فئات عمرية في هذه الصفحة.</li>
            </ul>
          </Section>
          <Section title="مصدر البيانات">
            <p className="text-[12px] leading-6 text-ink-muted">
              قاعدة بيانات المشاركات على هذه المنصة. آخر تحديث: <span className="text-ink">{updated}</span>.
              التحديث المباشر يعمل عبر قناة بث، ومع انقطاعها يعود التحديث الدوري كل 15 ثانية تلقائياً.
            </p>
          </Section>
        </div>
      )
    }
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-faint">
        <p>آخر تحديث: <span className="text-ink-muted">{updated}</span> · المصدر: قاعدة بيانات المشاركات</p>
        <p className="flex items-center gap-2">
          <span aria-hidden="true" className={`inline-block h-2 w-2 rounded-full ${live ? "bg-success" : "bg-warn"}`} />
          {live ? "تحديث مباشر" : "تحديث دوري كل 15 ثانية"}
        </p>
      </div>

      <Tabs tabs={tabs} value={tab} onChange={selectTab} label="أقسام الإحصائيات" />
    </div>
  );
}

function EmptyCard() {
  return (
    <div className="card card-pad text-center">
      <p className="text-sm font-semibold text-ink">لم تُحتسب أي مشاركة بعد</p>
      <p className="mx-auto mt-2 max-w-md text-[13px] leading-6 text-ink-muted">
        تظهر الأرقام هنا فور وصول أول مشاركة تجتاز التحقق الآلي. لا نعرض أرقاماً تقديرية في هذه الأثناء.
      </p>
    </div>
  );
}
