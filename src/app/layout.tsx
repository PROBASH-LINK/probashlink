// ফাইল পাথ: src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import {brandArtwork,brandDimensions} from "@/lib/branding/brand-assets";
import { mahmudaDashboardFontClass } from "@/components/companies/mahmuda-dashboard-fonts";
import "./globals.css";
import "@/components/medical-ui/theme.css";
import "@/components/enterprise-ui/theme.css";
import LegacyWidgets from "@/components/market/LegacyWidgets";
import FloatingUI from "@/components/FloatingUI";
import Providers from "./providers";
import ThemeProvider from "@/components/theme/ThemeProvider";
import SafeOfflineAssets from '@/components/SafeOfflineAssets';
import {medicalOperationsEnabled} from '@/lib/medical/operations-preview';
import { CountryProvider } from "@/context/CountryContext"; // 🚀 গ্লোবাল স্টেট প্রোভাইডার ইম্পোর্ট

// === SEO Metadata Setup ===
export const metadata: Metadata = {
  metadataBase: new URL('https://probashlink.com'),

  // Shared application identity; company pages keep their own legal attribution.
  title: {
    default: "PROBASHLINK | Team operations",
    template: "%s | PROBASHLINK",
  },

  verification: {
    google: "AbLJNwkMADhQYczwsZNjN--dKvvBr5Lxo81PzNSYThU",
  },
  applicationName: "PROBASHLINK",
  description: "PROBASHLINK connects approved agency teams, recruitment workflows and daily business operations.",

  // ১. SEO Keywords
  keywords: [
    "Recruiting Agency in Bangladesh",
    "Visa Processing Agency",
    "Manpower Solutions",
    "AL ISLAH INT.",
    "Jobs Abroad",
    "RL-1628",
    "Middle East Visa",
    "Best Travel Agency"
  ],
  authors: [{ name: "AL ISLAH INT.", url: "https://alislahint.com" }],

  // ২. Canonical URL
  alternates: {
    canonical: "/",
  },

  // ৩. Google Bot Settings
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },

  // ৪. OpenGraph
  openGraph: {
    title: "PROBASHLINK | Team operations",
    description: "Secure agency workspaces for recruitment and daily operations.",
    url: "https://probashlink.com",
    siteName: "PROBASHLINK",
    images: [
      {
        url: brandArtwork.dark,
        ...brandDimensions,
        alt: "PROBASH LINK",
      }
    ],
    locale: "en_US",
    type: "website",
  },

  // ৫. Twitter Card
  twitter: {
    card: "summary_large_image",
    title: "PROBASHLINK | Team operations",
    description: "Secure agency workspaces for recruitment and daily operations.",
    images: [brandArtwork.dark],
  },

  // App Router icon files supply favicon and Apple icon metadata for all routes.
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "PROBASHLINK",
  },
  other: {
    "facebook-domain-verification": "u74get9ni02hskg86k8lz662xp3k5p",
  },
};

export const viewport: Viewport = {
  themeColor: "#071426",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html data-theme="dark" lang="en" className={mahmudaDashboardFontClass} suppressHydrationWarning>
      {/* The theme is fixed on the <html> element above and re-applied by ThemeProvider, so no inline script is needed
          (an inline <script> in a React component is never run on the client and only logged a console error). */}
      <body suppressHydrationWarning>

        <ThemeProvider>
        <Providers allowThawabetCalling={process.env.PROBASHLINK_DATABASE_MODE === undefined}
          allowMedicalOperationsFixture={medicalOperationsEnabled('localhost:3000')}>
          <SafeOfflineAssets />
          {/* 🚀 Country Provider দিয়ে পুরো ওয়েবসাইট র‍্যাপ করা হলো */}
          <CountryProvider>

            {/* Tracking is disabled until public/private documents are isolated. */}

            {/* মেইন কন্টেন্ট */}
            {children}

            {/* ফ্লোটিং বাটন */}
            <LegacyWidgets><FloatingUI /></LegacyWidgets>

            {/* Speed Insights এবং Analytics */}

          </CountryProvider>
        </Providers>
        </ThemeProvider>

      </body>
    </html>
  );
}
