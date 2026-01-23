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
    // ফিক্স: fbq ফাংশনটি আছে কিনা চেক করে নেওয়া হচ্ছে
    if (loaded && typeof window !== "undefined" && (window as any).fbq) {
      fpixel.pageview();
    }
  }, [pathname, searchParams, loaded]);

  return (
    <>
      <Script
        id="fb-pixel"
        src="https://connect.facebook.net/en_US/fbevents.js"
        strategy="lazyOnload" 
        onLoad={() => {
          // স্ক্রিপ্ট লোড হওয়ার পর fbq সেটআপ করা হচ্ছে
          const win = window as any;
          
          if (!win.fbq) {
            win.fbq = function () {
              win.fbq.callMethod
                ? win.fbq.callMethod.apply(win.fbq, arguments)
                : win.fbq.queue.push(arguments);
            };
            win.fbq.push = win.fbq;
            win.fbq.loaded = true;
            win.fbq.version = "2.0";
            win.fbq.queue = [];
          }

          win.fbq("init", fpixel.FB_PIXEL_ID);
          win.fbq("track", "PageView");
          
          setLoaded(true); // এখন আমরা নিশ্চিত যে পিক্সেল লোড হয়েছে
        }}
      />
    </>
  );
}