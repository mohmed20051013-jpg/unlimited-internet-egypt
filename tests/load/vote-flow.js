// k6 load test. Install k6 (https://k6.io) and run against STAGING only (never production):
//   BASE_URL=https://staging.example.com k6 run -e SCENARIO=c1000 tests/load/vote-flow.js
// Scenarios: c1000 (1,000 VUs), c10000 (10,000 VUs), r100k (100,000 requests spread over 10 min), repeat (duplicate-submission attack), read (stats read pressure).
// Staging must use Turnstile TEST keys so /api/vote can be exercised; rate limits are per IP-hash, so run from multiple load-generator IPs or set TRUST_CLOUDFLARE=false and vary X-Forwarded-For.
import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE_URL || "http://localhost:3000";
const S = __ENV.SCENARIO || "c1000";

const scenarios = {
  c1000: { executor: "ramping-vus", stages: [{ duration: "1m", target: 1000 }, { duration: "3m", target: 1000 }, { duration: "30s", target: 0 }] },
  c10000: { executor: "ramping-vus", stages: [{ duration: "3m", target: 10000 }, { duration: "5m", target: 10000 }, { duration: "1m", target: 0 }] },
  r100k: { executor: "constant-arrival-rate", rate: 167, timeUnit: "1s", duration: "10m", preAllocatedVUs: 2000, maxVUs: 5000 },
  repeat: { executor: "per-vu-iterations", vus: 50, iterations: 20 },
  read: { executor: "constant-arrival-rate", rate: 2000, timeUnit: "1s", duration: "3m", preAllocatedVUs: 2000, maxVUs: 6000 }
};

export const options = {
  scenarios: { main: scenarios[S] },
  thresholds: { http_req_failed: ["rate<0.02"], http_req_duration: ["p(95)<800"] }
};

function fakeIp() { return `10.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}`; }

export default function () {
  const ip = fakeIp();
  if (S === "read") {
    const r = http.get(`${BASE}/api/stats`, { headers: { "X-Forwarded-For": ip } });
    check(r, { "stats 200/429": (x) => x.status === 200 || x.status === 429 });
    return;
  }
  const home = http.get(`${BASE}/`, { headers: { "X-Forwarded-For": ip } });
  check(home, { "home 200": (r) => r.status === 200 });
  const init = http.get(`${BASE}/api/vote/init`, { headers: { "X-Forwarded-For": ip } });
  if (init.status !== 200) return;
  const key = init.json("idempotencyKey");
  sleep(S === "repeat" ? 0 : 5); // human fill time (risk rule requires >= 4 s)
  const body = JSON.stringify({ governorate: "cairo", category: "remote-dev", problems: ["QUOTA_EXHAUSTED_EARLY"], renewals: "THREE", stance: "SUPPORT", consentProcessing: true, showNameInGallery: false, turnstileToken: "XXXX.DUMMY.TOKEN.XXXX", website: "" });
  const res = http.post(`${BASE}/api/vote`, body, { headers: { "Content-Type": "application/json", Origin: BASE, "X-Requested-With": "uie", "Idempotency-Key": key, "X-Forwarded-For": ip } });
  check(res, { "vote handled (201/409/429)": (r) => [201, 409, 429].includes(r.status) });
}
