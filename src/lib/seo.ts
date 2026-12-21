import type { Metadata } from "next";
import { SITE_NAME } from "./constants";

const OG_IMAGE = { url: "/brand/og-default-v2.png", width: 1200, height: 630, alt: SITE_NAME };

/**
 * Per-page social metadata. Without this, every page inherits the layout's openGraph object and
 * a shared /vote or /statistics link previews as the home page (wrong title, wrong URL).
 */
export function pageMetadata(input: { title: string; description: string; path: string }): Metadata {
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: input.path },
    openGraph: {
      type: "website",
      locale: "ar_EG",
      siteName: SITE_NAME,
      title: input.title,
      description: input.description,
      url: input.path,
      images: [OG_IMAGE]
    },
    twitter: { card: "summary_large_image", title: input.title, description: input.description, images: [OG_IMAGE.url] }
  };
}
