"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { useEffect, useState } from "react";
import * as fpixel from "@/lib/fpixel";

export default function FacebookPixel() {
  const [loaded, setLoaded] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // রাউট পরিবর্তন হলে পেজভিউ ট্র্যাক করবে
  useEffect(() => {
    if (!loaded) return;
    try {
      fpixel.pageview();
    } catch (error) {
      console.error("FB Pixel PageView Error:", error);
    }
  }, [pathname, searchParams, loaded]);

  return (
    <>
      <Script
        id="fb-pixel"
        src="https://connect.facebook.net/en_US/fbevents.js"
        /* 
           'lazyOnload' ব্যবহার করা হয়েছে যাতে এটি মেইন থ্রেডকে ব্লক না করে। 
           এটি মোবাইলের Real Experience Score (RES) বাড়াতে সাহায্য করবে।
        */
        strategy="lazyOnload" 
        onLoad={() => {
          setLoaded(true);
          // পিক্সেল ইনিশিয়ালাইজেশন
          if (typeof window !== "undefined" && (window as any).fbq) {
            (window as any).fbq("init", fpixel.FB_PIXEL_ID);
            (window as any).fbq("track", "PageView");
          }
        }}
      />
    </>
  );
}