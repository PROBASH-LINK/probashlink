import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 
import FacebookPixel from "@/components/FacebookPixel"; // <--- পিক্সেল ইম্পোর্ট
import { Suspense } from "react"; // <--- সাসপেন্স ইম্পোর্ট

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL('https://alislahint.com'),
  title: {
    default: "AL ISLAH INT. | Reliable Visa & Manpower Solutions",
    template: "%s | AL ISLAH INT.",
  },
  description: "Government approved recruiting agency (RL-1628) providing visa solutions for Middle East, Asia & Europe.",
  icons: {
    icon: "/images/fav.png", 
  },
  openGraph: {
    images: '/images/logo.png',
  },
  // PWA কনফিগারেশন
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Al Islah",
  },
  // Facebook Domain Verification Code
  other: {
    "facebook-domain-verification": "u74get9ni02hskg86k8lz662xp3k5p",
  },
};

// PWA থিম কালার এবং ভিউপোর্ট সেটিংস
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
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning={true}>
        
        {/* Facebook Pixel লোড করা হচ্ছে (Suspense এর ভেতরে) */}
        <Suspense fallback={null}>
          <FacebookPixel />
        </Suspense>

        {/* মেইন কন্টেন্ট */}
        {children}
        
        {/* ফ্লোটিং বাটন (WhatsApp/Back) */}
        <FloatingUI />
        
      </body>
    </html>
  );
}