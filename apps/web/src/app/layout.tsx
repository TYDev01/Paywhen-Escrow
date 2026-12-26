import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "./editorial.css";
import { RouteProgress } from "@/components/ui/route-progress";
import { ConfirmHost } from "@/components/ui/confirm-host";
import { AppToaster } from "@/components/ui/app-toaster";

// Self-hosted via next/font/local using woff2 files committed to the repo
// (src/fonts). This keeps the build network-independent — no fetch from Google
// at build time — while still giving next/font's benefits: no third-party
// request, no render-blocking stylesheet, and no layout shift. The files are the
// `latin` subset of the variable fonts. Exposed as CSS variables that globals.css
// maps onto --font-sans / --font-display.
const inter = localFont({
  src: "../fonts/inter-latin.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-inter",
});
const spaceGrotesk = localFont({
  src: "../fonts/space-grotesk-latin.woff2",
  weight: "300 700",
  display: "swap",
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: {
    default: "Pay When You See — Secure payments for buyers and sellers",
    template: "%s · Pay When You See",
  },
  description:
    "A modern escrow platform that holds payment until both sides are satisfied. Buyer protection, seller protection, transparent fees.",
  icons: {
    icon: [{ url: "/favicon.png", type: "image/png" }],
    apple: [{ url: "/favicon.png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#F7F6FC",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The inline theme script adds `dark` before hydration; that one attribute is expected to differ.
    <html lang="en" className={`${inter.variable} ${spaceGrotesk.variable}`} suppressHydrationWarning>
      <head>
        {/*
          Apply the saved (or OS-preferred) theme before first paint so pages
          never flash the wrong colours. Shares the `escrow.theme` key and the
          `.dark` class used by the dashboard, admin and public toggles.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('escrow.theme');var d=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <RouteProgress />
        {/* Before the page so it subscribes first: toasts fired on page load aren't lost. */}
        <AppToaster />
        <ConfirmHost />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-fg"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
