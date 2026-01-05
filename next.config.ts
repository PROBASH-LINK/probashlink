import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // output: "export", <--- এই লাইনটি মুছে দিন বা কমেন্ট করুন
  images: {
    unoptimized: true,
  },
  // trailingSlash রাখার দরকার নেই Node.js মোডে
};

export default nextConfig;
