import { SpeedInsights } from "@vercel/speed-insights/next"
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 


const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL('https://alislahint.com'), // আপনার ডোমেইন (অপশনাল)
  title: {
    default: "AL ISLAH-Team-as-a-Service । Reliable Visa & Manpower Solutions for Middle East, Asia & Europe",
    template: "%s | AL ISLAH INT.",
  },
  description: "Government approved recruiting agency (RL-1628) providing visa solutions for Middle East, Asia & Europe.",
  
  // === ফ্যাভিকন আপডেট করা হয়েছে ===
  icons: {
    icon: "/images/fav.png",       // সাধারণ আইকন
    shortcut: "/images/fav.png",   // শর্টকাট আইকন
    apple: "/images/fav.png",      // অ্যাপল ডিভাইসের জন্য
  },
  
  openGraph: {
    images: '/images/fav.png', // সোশ্যাল মিডিয়া শেয়ার প্রিভিউ
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning={true}>
        {children}
        <FloatingUI />
        <SpeedInsights />
      </body>
    </html>
  );
}
