import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import FloatingUI from "@/components/FloatingUI"; 
import FacebookPixel from "@/components/FacebookPixel"; 
import { Suspense } from "react"; 
import Providers from "./providers"; // <--- ১. নতুন Providers ইম্পোর্ট করা হলো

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
    <html lang="en">
      <body className={inter.className} suppressHydrationWarning={true}>
        
        {/* ২. Providers দিয়ে অ্যাপটি র‍্যাপ (Wrap) করা হলো */}
        <Providers>
          
          {/* Facebook Pixel */}
          <Suspense fallback={null}>
            <FacebookPixel />
          </Suspense>

          {/* মেইন কন্টেন্ট */}
          {children}
          
          {/* ফ্লোটিং বাটন */}
          <FloatingUI />
          
        </Providers>

      </body>
    </html>
  );
}