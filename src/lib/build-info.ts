/** Build provenance shown publicly so anyone can match the running site to a commit. */
export const REPO_URL = process.env.NEXT_PUBLIC_REPO_URL || "https://github.com/mohmed20051013-jpg/unlimited-internet-egypt";
export const BUILD_COMMIT = process.env.NEXT_PUBLIC_BUILD_COMMIT || "unknown";
export const BUILD_TIME = process.env.NEXT_PUBLIC_BUILD_TIME || "";

export const commitUrl = (hash: string) => (hash && hash !== "unknown" ? `${REPO_URL}/commit/${hash}` : REPO_URL);

export function buildTimeText(): string {
  if (!BUILD_TIME) return "غير معروف";
  try {
    return new Intl.DateTimeFormat("ar-EG-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" }).format(new Date(BUILD_TIME));
  } catch {
    return BUILD_TIME;
  }
}
