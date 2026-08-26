// ফাইল পাথ: next.config.ts
import type { NextConfig } from "next";
import withPWAInit from "@ducanh2912/next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  disable: process.env.NODE_ENV === "development", 
  workboxOptions: {
    disableDevLogs: true,
  },
});

const nextConfig: NextConfig = {
  // ১. টাইপস্ক্রিপ্ট বিল্ড এরর ইগনোর
  typescript: {
    ignoreBuildErrors: true,
  },

  // ২. Vercel লগ খরচ কমানোর জন্য প্রোডাকশনে console.log রিমুভ
  compiler: {
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },

  // ৩. ইমেজ কনফিগারেশন
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
};

export default withPWA(nextConfig);