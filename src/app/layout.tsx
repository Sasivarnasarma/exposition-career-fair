import type { Metadata, Viewport } from "next";
import {
  canonicalOrigin,
  siteDescription,
  socialImage,
  searchIndexingEnabled,
} from "@/config/seo";
import { DM_Sans } from "next/font/google";
import { MotionProvider } from "@/components/providers/motion-provider";
import { ConsoleGreeting } from "@/components/providers/console-greeting";
import { QaWebVitals } from "@/components/providers/qa-web-vitals";
import { WebAnalytics } from "@/components/providers/web-analytics";
import "./globals.css";

const interfaceFont = DM_Sans({
  subsets: ["latin"],
  variable: "--font-interface",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0c0c0c",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  metadataBase: new URL(canonicalOrigin),
  applicationName: "Industrial Week 2027",
  category: "education",
  authors: [
    { name: "Sasivarnasarma", url: "https://github.com/Sasivarnasarma" },
  ],
  creator: "Exposition Industrial Week organising committee",
  formatDetection: { telephone: false },
  robots: {
    index: searchIndexingEnabled(),
    follow: true,
    googleBot: {
      index: searchIndexingEnabled(),
      follow: true,
      "max-image-preview": "large",
    },
  },
  openGraph: {
    type: "website",
    locale: "en_LK",
    siteName: "Industrial Week 2027",
    title: "Industrial Week 2027",
    description: siteDescription,
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: "Industrial Week 2027",
    description: siteDescription,
    images: [socialImage.url],
  },
  title: {
    default: "Industrial Week 2027",
    template: "%s | Industrial Week 2027",
  },
  description: siteDescription,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`dark ${interfaceFont.variable}`}
    >
      <body className="min-h-screen antialiased">
        <a
          href="#main-content"
          className="sr-only fixed top-3 left-3 z-50 rounded-lg bg-primary px-5 py-3 text-primary-foreground focus:not-sr-only"
        >
          Skip to content
        </a>
        <MotionProvider>{children}</MotionProvider>
        <ConsoleGreeting />
        {process.env.VERCEL_ENV === "production" && <WebAnalytics />}
        {process.env.NODE_ENV === "development" &&
          process.env.EXPOSITION_QA === "true" && <QaWebVitals />}
      </body>
    </html>
  );
}
