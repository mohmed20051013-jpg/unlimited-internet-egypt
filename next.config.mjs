import { execSync } from "node:child_process";

/** @type {import('next').NextConfig} */
// Build provenance: the commit this bundle was built from. Falls back to the local git HEAD,
// and to "unknown" on a machine without git (the UI then says so instead of inventing a hash).
const commit = (() => {
  const fromEnv = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GIT_COMMIT;
  if (fromEnv) return String(fromEnv).trim();
  try {
    return execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
})();

const nextConfig = {
  env: {
    NEXT_PUBLIC_BUILD_COMMIT: commit ? commit.slice(0, 7) : "unknown",
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
    NEXT_PUBLIC_REPO_URL: "https://github.com/mohmed20051013-jpg/unlimited-internet-egypt"
  },
  output: "standalone",
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  reactStrictMode: true,
  serverExternalPackages: ["exceljs"],
  images: { formats: ["image/avif", "image/webp"] },
  async headers() {
    // CSP (with nonce) is set per-request in src/middleware.ts. Static headers here.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" }
        ]
      }
    ];
  }
};
export default nextConfig;
