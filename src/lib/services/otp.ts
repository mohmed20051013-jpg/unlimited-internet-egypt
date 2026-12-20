import { env, otpEnabled } from "../env";

function auth() {
  const e = env();
  return "Basic " + Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString("base64");
}
const base = () => `https://verify.twilio.com/v2/Services/${env().TWILIO_VERIFY_SERVICE_SID}`;

/** Twilio Verify holds the code; we never see or store it. Requires external account setup (see docs/DEPLOYMENT.md). */
export async function startOtp(phone: string): Promise<boolean> {
  if (!otpEnabled()) return false;
  const res = await fetch(`${base()}/Verifications`, {
    method: "POST",
    headers: { Authorization: auth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: phone, Channel: "sms" }),
    signal: AbortSignal.timeout(8000)
  });
  return res.ok;
}

export async function checkOtp(phone: string, code: string): Promise<boolean> {
  if (!otpEnabled()) return false;
  const res = await fetch(`${base()}/VerificationCheck`, {
    method: "POST",
    headers: { Authorization: auth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: phone, Code: code }),
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) return false;
  const data = (await res.json()) as { status?: string };
  return data.status === "approved";
}
