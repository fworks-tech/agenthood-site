import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import Script from "next/script";
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { Notifications } from "@mantine/notifications";
import { NavigationProgress } from "@mantine/nprogress";
import GlobalSpotlight from "./components/GlobalSpotlight";
import theme from "../mantine-theme.mjs";
import "./globals.css";
import { agents } from "./(main)/studio/_data/agents";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const SITE_URL = "https://agenthood.flabs.tech";
const TITLE = "Agenthood — A full AI engineering team that earns every merge";
const DESCRIPTION =
  `A ${agents.length}-member AI society — planners, builders, reviewers, auditors — that runs your whole software lifecycle. Hand them a task or run them autonomously. 7 LLM providers, any runtime, no built-in provider default, every decision auditable.`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090b",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    "AI agents",
    "developer tools",
    "Claude Code",
    "Cursor",
    "Markdown skill files",
    "AI engineering team",
    "open source",
  ],
  authors: [{ name: "Fabio Ritzel Borges", url: "https://flabs.tech" }],
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    siteName: "Agenthood",
    type: "website",
    images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Agenthood" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/opengraph-image"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Agenthood",
  description: DESCRIPTION,
  url: SITE_URL,
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Any",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Person", name: "Fabio Ritzel Borges", url: "https://flabs.tech" },
  codeRepository: "https://github.com/fworks-tech/agenthood",
  license: "https://github.com/fworks-tech/agenthood/blob/main/LICENSE",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} h-full antialiased`}
      {...mantineHtmlProps}
    >
      <head>
        <ColorSchemeScript defaultColorScheme="dark" />
        <meta property="og:author" content="Fabio Ritzel Borges" />
        <Script
          id="json-ld"
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <MantineProvider theme={theme} defaultColorScheme="dark">
          <ModalsProvider>
            <NavigationProgress />
            <Notifications position="bottom-right" />
            <GlobalSpotlight />
            <a
              href="#main-content"
              className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:text-white focus:outline-none"
            >
              Skip to main content
            </a>
            <div id="main-content" className="flex flex-col flex-1">
              {children}
            </div>
          </ModalsProvider>
        </MantineProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
