import type { Metadata } from "next";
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