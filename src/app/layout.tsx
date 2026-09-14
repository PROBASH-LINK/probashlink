// ফাইল পাথ: src/app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 
import AIChatWidget from "@/components/AIChatWidget"; // 🎯 নতুন AI চ্যাট উইজেট ইম্পোর্ট
import FacebookPixel from "@/components/FacebookPixel"; 
import { Suspense } from "react"; 
import Providers from "./providers";
import { CountryProvider } from "@/context/CountryContext"; // 🚀 গ্লোবাল স্টেট প্রোভাইডার ইম্পোর্ট
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/react";

// Font Display Swap (মোবাইল পারফরম্যান্সের জন্য)
const inter = Inter({ 
  subsets: ["latin"],
  display: 'swap', 
});

// === SEO Metadata Setup ===
export const metadata: Metadata = {
  metadataBase: new URL('https://alislahint.com'),
  
  // 🎯 UPDATE: মেইন এবং ফিক্সড আকর্ষণীয় টাইটেল (ক্যাশ ইস্যু সলভড)
  title: {
    default: "🚀 ১ মাসেই ভিসা + নিশ্চিত ফ্লাইট | RL-1628",
    template: "%s | RL-1628",
  },
  
  verification: {
    google: "AbLJNwkMADhQYczwsZNjN--dKvvBr5Lxo81PzNSYThU",
  },
  description: "Government approved recruiting agency (RL-1628) providing visa solutions for Middle East, Asia & Europe. Trusted manpower exporter from Bangladesh.",
  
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

  icons: {
    icon: "/images/fav.png", 
    apple: "/images/fav.png",
  },

  // ৪. OpenGraph
  openGraph: {
    title: "🚀 ১ মাসেই ভিসা + নিশ্চিত ফ্লাইট | RL-1628",
    description: "Government approved recruiting agency (RL-1628) providing visa solutions.",
    url: "https://alislahint.com",
    siteName: "AL ISLAH INT.",
    images: [
      {
        url: "/images/logo.png",
        width: 1200,
        height: 630,
        alt: "AL ISLAH INT. Official Logo",
      }
    ],
    locale: "en_US",
    type: "website",
  },

  // ৫. Twitter Card
  twitter: {
    card: "summary_large_image",
    title: "🚀 ১ মাসেই ভিসা + নিশ্চিত ফ্লাইট | RL-1628",
    description: "Government approved recruiting agency (RL-1628).",
    images: ["/images/logo.png"],
  },

  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Al Islah",
  },
  other: {
    "facebook-domain-verification": "u74get9ni02hskg86k8lz662xp3k5p",
  },
};

export const viewport: Viewport = {
  themeColor: "#2563eb", 
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        
        <Providers>
          {/* 🚀 Country Provider দিয়ে পুরো ওয়েবসাইট র‍্যাপ করা হলো */}
          <CountryProvider>
            
            {/* Facebook Pixel */}
            <Suspense fallback={null}>
              <FacebookPixel />
            </Suspense>

            {/* মেইন কন্টেন্ট */}
            {children}
            
            {/* ফ্লোটিং বাটন */}
            <FloatingUI />

            {/* Speed Insights এবং Analytics */}
            <SpeedInsights />
            <Analytics />
            
          </CountryProvider>
        </Providers>

      </body>
    </html>
  );
}