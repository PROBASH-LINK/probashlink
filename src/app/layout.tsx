import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 
import FacebookPixel from "@/components/FacebookPixel"; 
import { Suspense } from "react"; 
import Providers from "./providers";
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
  
  title: {
    default: "AL ISLAH INT. | Reliable Visa & Manpower Solutions",
    template: "%s | AL ISLAH INT.",
  },
  // এই অংশটুকু নতুন করে যুক্ত করুন 👇
  verification: {
    google: "AbLJNwkMADhQYczwsZNjN--dKvvBr5Lxo81PzNSYThU",
  },
  description: "Government approved recruiting agency (RL-1628) providing visa solutions for Middle East, Asia & Europe. Trusted manpower exporter from Bangladesh.",
  
  // ১. SEO Keywords (গুগল সার্চের জন্য খুবই জরুরি)
  keywords:[
    "Recruiting Agency in Bangladesh", 
    "Visa Processing Agency", 
    "Manpower Solutions", 
    "AL ISLAH INT.", 
    "Jobs Abroad", 
    "RL-1628", 
    "Middle East Visa",
    "Best Travel Agency"
  ],
  authors:[{ name: "AL ISLAH INT.", url: "https://alislahint.com" }],
  
  // ২. Canonical URL (Duplicate কন্টেন্ট সমস্যা এড়াতে)
  alternates: {
    canonical: "/",
  },

  // ৩. Google Bot Settings (গুগলকে দ্রুত ইনডেক্স করতে বলা)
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
    apple: "/images/fav.png", // অ্যাপল ডিভাইসের জন্য আইকন
  },

  // ৪. OpenGraph (ফেসবুক/হোয়াটসঅ্যাপে লিংক শেয়ার করলে সুন্দর কার্ড দেখাবে)
  openGraph: {
    title: "AL ISLAH INT. | Reliable Visa & Manpower Solutions",
    description: "Government approved recruiting agency (RL-1628) providing visa solutions.",
    url: "https://alislahint.com",
    siteName: "AL ISLAH INT.",
    images:[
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

  // ৫. Twitter Card (টুইটারে শেয়ার করার জন্য)
  twitter: {
    card: "summary_large_image",
    title: "AL ISLAH INT. | Reliable Visa Solutions",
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
          
        </Providers>

      </body>
    </html>
  );
}