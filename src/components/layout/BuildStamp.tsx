import { BUILD_COMMIT, REPO_URL, buildTimeText, commitUrl } from "@/lib/build-info";

/** Small, honest provenance line: which commit and when. Used on /about and /verify. */
export function BuildStamp({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-6 text-ink-faint ${className}`}>
      النسخة المنشورة:{" "}
      <a href={commitUrl(BUILD_COMMIT)} className="btn-link text-[11px]" target="_blank" rel="noopener" dir="ltr">
        {BUILD_COMMIT}
      </a>{" "}
      · تاريخ البناء: {buildTimeText()} ·{" "}
      <a href={REPO_URL} className="btn-link text-[11px]" target="_blank" rel="noopener">الكود المصدري</a>
    </p>
  );
}
