import type { Metadata, Viewport } from "next";
import { Cairo, IBM_Plex_Sans_Arabic } from "next/font/google";
import { headers } from "next/headers";
import "@/styles/globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { HASHTAG, SITE_NAME } from "@/lib/constants";
import { siteUrl } from "@/lib/site";

const body = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
  preload: true,
  adjustFontFallback: true
});

const display = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["700"],
  variable: "--font-display",
  display: "swap",
  preload: false
});

const site = siteUrl();
const description =
  "استطلاع لآراء وتجارب مستخدمي الإنترنت في مصر حول ساعات الباقات الحالية ومعدلات الاستهلاك الشهري وتكلفة الباقات الإضافية، لتكوين مؤشر إحصائي يعكس احتياجات السوق. شارك واحصل على بطاقة مشاركة.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: `${SITE_NAME} — ${HASHTAG}`, template: `%s | ${SITE_NAME}` },
  description,
  applicationName: SITE_NAME,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ar_EG",
    siteName: SITE_NAME,
    title: SITE_NAME,
    description,
    url: site,
    images: [{ url: "/brand/og-default-v2.png", width: 1200, height: 630, alt: SITE_NAME }]
  },
  twitter: { card: "summary_large_image", title: SITE_NAME, description, images: ["/brand/og-default-v2.png"] },
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icon.png?v=2", sizes: "32x32", type: "image/png" }],
    apple: "/apple-icon.png?v=2"
  },
  formatDetection: { telephone: false }
};

export const viewport: Viewport = {
  themeColor: "#08121F",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark"
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading request headers keeps the per-request CSP nonce available to inline scripts.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: HASHTAG,
    url: site,
    inLanguage: "ar",
    description
  };
  return (
    <html lang="ar" dir="rtl" className={`${body.variable} ${display.variable}`}>
      <body className="flex min-h-dvh flex-col antialiased">
        <script type="application/ld+json" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <a href="#main" className="skip-link">تخطّي إلى المحتوى</a>
        <Header />
        <main id="main" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
