import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 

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
  // Facebook Domain Verification Code (Updated)
  other: {
    "facebook-domain-verification": "on4hktwsb116xtvpzufs792d8cto1l",
  },
};

// PWA থিম কালার এবং ভিউপোর্ট সেটিংস
export const viewport: Viewport = {
  themeColor: "#2563eb", // মোবাইলের স্ট্যাটাস বারের জন্য নীল কালার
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
        
        {/* মেইন কন্টেন্ট */}
        {children}
        
        {/* ফ্লোটিং বাটন (WhatsApp/Back) */}
        <FloatingUI />
        
      </body>
    </html>
  );
}