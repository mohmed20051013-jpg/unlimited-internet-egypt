import { prisma } from "../db/prisma";

export type SecurityEventInput = {
  type: string;
  severity?: "INFO" | "WARN" | "CRITICAL";
  ipHash?: string;
  path?: string;
  detail?: Record<string, unknown>;
};

/** Best-effort: never throws, so logging can never break a request. */
export async function logSecurityEvent(e: SecurityEventInput): Promise<void> {
  try {
    await prisma.securityEvent.create({
      data: { type: e.type, severity: e.severity ?? "WARN", ipHash: e.ipHash, path: e.path?.slice(0, 200), detail: (e.detail ?? undefined) as never }
    });
  } catch (err) {
    console.error("[security-event] failed to persist", e.type, (err as Error).message);
  }
}
