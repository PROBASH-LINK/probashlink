"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { useEffect } from "react";
import * as fpixel from "@/lib/fpixel";

export default function FacebookPixel() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // রাউট বা পেজ পরিবর্তন হলে পেজভিউ ট্র্যাক করবে
  useEffect(() => {
    fpixel.pageview();
  }, [pathname, searchParams]);

  return (
    <Script
      id="fb-pixel"
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `
          !function(f,b,e,v,n,t,s)
          {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
          n.callMethod.apply(n,arguments):n.queue.push(arguments)};
          if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
          n.queue=[];t=b.createElement(e);t.async=!0;
          t.src=v;s=b.getElementsByTagName(e)[0];
          s.parentNode.insertBefore(t,s)}(window, document,'script',
          'https://connect.facebook.net/en_US/fbevents.js');
          
          /* পিক্সেল ১ ইনিশিয়ালাইজ করা হচ্ছে */
          fbq('init', '${fpixel.FB_PIXEL_ID_1}');
          
          /* পিক্সেল ২ ইনিশিয়ালাইজ করা হচ্ছে */
          fbq('init', '${fpixel.FB_PIXEL_ID_2}');
          
          /* PageView ইভেন্ট কল করা হচ্ছে (এটি স্বয়ংক্রিয়ভাবে দুটি পিক্সেলেই ডাটা পাঠাবে) */
          fbq('track', 'PageView');
        `,
      }}
    />
  );
}