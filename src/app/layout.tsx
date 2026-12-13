import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Fraunces, Atkinson_Hyperlegible } from "next/font/google";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import ChefDock from "@/components/ChefDock";
import MobileTabBar from "@/components/MobileTabBar";
import InstallPrompt from "@/components/InstallPrompt";
import ServiceWorker from "@/components/ServiceWorker";
import OfflineBanner from "@/components/OfflineBanner";
import ExpiryNudge from "@/components/ExpiryNudge";

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  axes: ["SOFT", "WONK", "opsz"],
});
const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: {
    default: "coci",
    template: "%s · coci",
  },
  description:
    "List the ingredients you already have, set a budget, and coci drafts a day-by-day meal plan plus a shopping list of what's missing.",
  applicationName: "coci",
  manifest: "/manifest.webmanifest",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website",
    siteName: "coci",
    title: "coci, your cocina buddy",
    description:
      "Plan palengke meals around what is actually in your kitchen, then share the board with your comares.",
    images: [{ url: "/icons/icon-512.png", width: 512, height: 512, alt: "coci" }],
  },
  twitter: {
    card: "summary",
    title: "coci, your cocina buddy",
    description:
      "Plan palengke meals around what is actually in your kitchen, then share the board with your comares.",
  },
  appleWebApp: {
    capable: true,
    title: "coci",
    statusBarStyle: "default",
    startupImage: [
      {
        url: "/splash/apple-splash-1170x2532.png",
        media:
          "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)",
      },
      {
        url: "/splash/apple-splash-1284x2778.png",
        media:
          "(device-width: 428px) and (device-height: 926px) and (-webkit-device-pixel-ratio: 3)",
      },
      {
        url: "/splash/apple-splash-1290x2796.png",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)",
      },
      {
        url: "/splash/apple-splash-1536x2048.png",
        media:
          "(device-width: 768px) and (device-height: 1024px) and (-webkit-device-pixel-ratio: 2)",
      },
      {
        url: "/splash/apple-splash-1668x2388.png",
        media:
          "(device-width: 834px) and (device-height: 1194px) and (-webkit-device-pixel-ratio: 2)",
      },
      {
        url: "/splash/apple-splash-2048x2732.png",
        media:
          "(device-width: 1024px) and (device-height: 1366px) and (-webkit-device-pixel-ratio: 2)",
      },
    ],
  },
  formatDetection: {
    telephone: false,
    date: false,
    address: false,
    email: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // notches get real padding now that the chrome is fixed
  interactiveWidget: "resizes-content", // Android Chrome keeps the chat above the keyboard
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f1e5" },
    { media: "(prefers-color-scheme: dark)", color: "#201d15" },
  ],
};

const themeInit = `
(function(){
  try {
    var t = localStorage.getItem("pantrypal.theme");
    if (!t) t = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    if (t === "dark") document.documentElement.setAttribute("data-theme", "dark");
    if (localStorage.getItem("coci.lang") === "tl") document.documentElement.lang = "tl";
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Middleware mints the CSP nonce per request; Next uses the same value for
  // its own scripts, and the theme bootstrap needs it explicitly.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  const saveData = (requestHeaders.get("save-data") ?? "").toLowerCase() === "on";
  const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "") || null;

  return (
    <html lang="en" suppressHydrationWarning data-save-data={saveData ? "1" : undefined}>
      <head>
        {/* The async layout streams the metadata block after the body, which
            Lighthouse (and some browsers) never see as a manifest link. Keep
            this one in the real head; metadata repeats it harmlessly. */}
        <link rel="manifest" href="/manifest.webmanifest" />
        {/* Boards and auth talk to Supabase directly; warm that connection
            while the HTML is still parsing. */}
        {supabaseOrigin && (
          <>
            <link rel="preconnect" href={supabaseOrigin} crossOrigin="anonymous" />
            <link rel="dns-prefetch" href={supabaseOrigin} />
          </>
        )}
        {/* React does not hydrate the nonce attribute, so the server value can
            never match. The script has already run by then. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: themeInit }}
        />
      </head>
      <body className={`${fraunces.variable} ${atkinson.variable} font-body`}>
        <a href="#pp-main" className="skip-link">
          Skip to main content
        </a>
        {children}
        <MobileTabBar />
        <OfflineBanner />
        <ExpiryNudge />
        <InstallPrompt />
        <ChefDock />
        <ServiceWorker />
        <Analytics />
        <SpeedInsights />
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              background: "var(--card)",
              color: "var(--ink)",
              border: "1px solid var(--line)",
              borderRadius: "4px",
              fontSize: "0.9rem",
            },
          }}
        />
      </body>
    </html>
  );
}
