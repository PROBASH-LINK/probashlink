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

// 🎯 ১. রেন্ডম টাইটেলগুলোর লিস্ট
const randomTitles =[
  "🚀 ১ মাসেই ভিসা + নিশ্চিত ফ্লাইট",
  "💰 ভিসার আগে কোনো টাকা নয়!",
  "📜 ৩০০ টাকার স্ট্যাম্পে লিখিত গ্যারান্টি",
  "🚘 সৌদি আরবে নিশ্চিত ড্রাইভিং ভিসা!",
  "🤝 দালাল ছাড়া সরাসরি কোম্পানি ভিসা",
  "💼 ফ্রি থাকা-খাওয়া ও মেডিকেল সুবিধা",
  "⏱️ মাত্র ৩০ দিনে প্রবাস যাত্রার স্বপ্ন পূরণ",
  "🎯 কথা ও কাজে ১০০% মিলের নিশ্চয়তা",
  "🇸🇦 ফুড ডেলিভারি কার ড্রাইভার নিয়োগ",
  "⭐ আল ইসলাহ ইন্টারন্যাশনাল"
];

// 🎯 ২. ফাংশন যা প্রতিটি লোডে একটি রেন্ডম টাইটেল দিবে (শেষে RL-1628 যুক্ত করে)
const getRandomTitle = () => {
  const randomIndex = Math.floor(Math.random() * randomTitles.length);
  return randomTitles[randomIndex] + " | RL-1628";
};

// === SEO Metadata Setup ===
// 🎯 ৩. generateMetadata ফাংশন ব্যবহার করা হলো (ডাইনামিক টাইটেলের জন্য)
export async function generateMetadata(): Promise<Metadata> {
  const dynamicTitle = getRandomTitle();

  return {
    metadataBase: new URL('https://alislahint.com'),
    
    title: {
      default: dynamicTitle,
      template: "%s | RL-1628", // 🎯 আপডেট করা হলো
    },
    
    verification: {
      google: "AbLJNwkMADhQYczwsZNjN--dKvvBr5Lxo81PzNSYThU",
    },
    description: "Government approved recruiting agency (RL-1628) providing visa solutions for Middle East, Asia & Europe. Trusted manpower exporter from Bangladesh.",
    
    // ১. SEO Keywords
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

    // ৪. OpenGraph (ফেসবুক/হোয়াটসঅ্যাপে লিংক শেয়ার করলে সুন্দর কার্ড দেখাবে)
    openGraph: {
      title: dynamicTitle, // 🎯 ডাইনামিক টাইটেল এখানেও কাজ করবে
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

    // ৫. Twitter Card
    twitter: {
      card: "summary_large_image",
      title: dynamicTitle, // 🎯 ডাইনামিক টাইটেল এখানেও কাজ করবে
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
}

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