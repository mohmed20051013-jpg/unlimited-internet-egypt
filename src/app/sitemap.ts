import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const now = new Date();
  return ["/", "/vote", "/statistics", "/participants", "/privacy"].map((p) => ({ url: `${base}${p}`, lastModified: now, changeFrequency: p === "/statistics" ? "hourly" : "weekly", priority: p === "/" ? 1 : 0.7 }));
}
