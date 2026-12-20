export type RiskInput = {
  honeypotFilled: boolean;
  /** milliseconds between form init and submit, measured by the server from a signed stamp; null = stamp missing/invalid */
  fillMs: number | null;
  displayName?: string | null;
  quarantineMode: boolean;
};

export type RiskResult = {
  score: number;
  flags: string[];
  status: "AUTO_VERIFIED" | "UNDER_REVIEW";
};

export const REVIEW_THRESHOLD = 50;
export const MIN_HUMAN_FILL_MS = 4000;

const URL_LIKE = /(https?:\/\/|www\.|t\.me\/|@\w{3,}|\.(com|net|org|ru|xyz)\b)/i;

/** Deterministic, explainable rules. No device fingerprinting, no IP blocking. */
export function evaluateRisk(input: RiskInput): RiskResult {
  const flags: string[] = [];
  let score = 0;

  if (input.honeypotFilled) {
    score += 100;
    flags.push("honeypot_filled");
  }
  if (input.fillMs === null) {
    score += 40;
    flags.push("form_stamp_missing");
  } else if (input.fillMs < MIN_HUMAN_FILL_MS) {
    score += 60;
    flags.push("filled_too_fast");
  }
  const name = input.displayName?.trim();
  if (name) {
    if (URL_LIKE.test(name)) {
      score += 50;
      flags.push("name_looks_like_link");
    }
    if (/(.)\1{5,}/.test(name)) {
      score += 20;
      flags.push("name_repeated_chars");
    }
  }
  if (input.quarantineMode) {
    score += 100;
    flags.push("quarantine_mode");
  }

  return { score, flags, status: score >= REVIEW_THRESHOLD ? "UNDER_REVIEW" : "AUTO_VERIFIED" };
}
