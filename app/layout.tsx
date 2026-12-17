import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Geist, Playfair_Display } from "next/font/google";
import { AppDataProvider } from "./lib/app-data";
import { LanguageProvider } from "./lib/i18n";
import {
  isLocale,
  LOCALE_COOKIE,
  localeFromAcceptLanguage,
} from "./lib/locale";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const SITE_DESCRIPTION =
  "Add homes you're considering — we score them against your must-haves and true monthly cost. No listings, no agents.";

export const metadata: Metadata = {
  // Absolute base for share-preview URLs (og:image etc. from the
  // opengraph-image / twitter-image file conventions).
  metadataBase: new URL("https://home-edit.jarsey1.workers.dev"),
  title: "The Next Home Edit",
  description: SITE_DESCRIPTION,
  applicationName: "The Next Home Edit",
  openGraph: {
    type: "website",
    siteName: "The Next Home Edit",
    title: "The Next Home Edit",
    description: SITE_DESCRIPTION,
    url: "/",
    locale: "en_US",
    alternateLocale: ["es_US"],
  },
  twitter: {
    card: "summary_large_image",
    title: "The Next Home Edit",
    description: SITE_DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    title: "Home Edit",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf8f3",
  viewportFit: "cover",
};

// The saved language cookie decides <html lang> before paint; on a first
// visit (no cookie) the device's Accept-Language is used instead.
export default async function RootLayout({
  children,
}: LayoutProps<"/">) {
  const cookieStore = await cookies();
  const storedLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(storedLocale)
    ? storedLocale
    : localeFromAcceptLanguage((await headers()).get("accept-language"));

  return (
    <html
      lang={locale}
      // Extensions such as Grammarly inject attributes/children before React
      // hydrates. Suppress the noisy warning; the app's own markup is stable.
      suppressHydrationWarning
      className={`${geistSans.variable} ${playfair.variable} h-full antialiased`}
    >
      <body suppressHydrationWarning className="flex min-h-full flex-col">
        <LanguageProvider initialLocale={locale}>
          <AppDataProvider>{children}</AppDataProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
