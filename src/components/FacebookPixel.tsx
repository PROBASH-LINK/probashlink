// ফাইল পাথ: src/components/FacebookPixel.tsx
"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { useEffect } from "react";
import * as fpixel from "@/lib/fpixel";

export default function FacebookPixel() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    fpixel.pageview();
  }, [pathname, searchParams]);

  return (
    <>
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
            
            /* ৪টি পিক্সেল ইনিশিয়ালাইজ করা হচ্ছে */
            fbq('init', '${fpixel.FB_PIXEL_ID_1}');
            fbq('init', '${fpixel.FB_PIXEL_ID_2}');
            fbq('init', '${fpixel.FB_PIXEL_ID_3}');
            fbq('init', '${fpixel.FB_PIXEL_ID_4}');
            
            /* PageView জোর করে ৪টিতেই পাঠানো হচ্ছে */
            fbq('trackSingle', '${fpixel.FB_PIXEL_ID_1}', 'PageView');
            fbq('trackSingle', '${fpixel.FB_PIXEL_ID_2}', 'PageView');
            fbq('trackSingle', '${fpixel.FB_PIXEL_ID_3}', 'PageView');
            fbq('trackSingle', '${fpixel.FB_PIXEL_ID_4}', 'PageView');
          `,
        }}
      />
      
      {/* Noscript (যদি কারো ব্রাউজারে জাভাস্ক্রিপ্ট অফ থাকে) */}
      <noscript>
        <img height="1" width="1" style={{ display: "none" }} src={`https://www.facebook.com/tr?id=${fpixel.FB_PIXEL_ID_1}&ev=PageView&noscript=1`} alt="pixel-1"/>
        <img height="1" width="1" style={{ display: "none" }} src={`https://www.facebook.com/tr?id=${fpixel.FB_PIXEL_ID_2}&ev=PageView&noscript=1`} alt="pixel-2"/>
        <img height="1" width="1" style={{ display: "none" }} src={`https://www.facebook.com/tr?id=${fpixel.FB_PIXEL_ID_3}&ev=PageView&noscript=1`} alt="pixel-3"/>
        <img height="1" width="1" style={{ display: "none" }} src={`https://www.facebook.com/tr?id=${fpixel.FB_PIXEL_ID_4}&ev=PageView&noscript=1`} alt="pixel-4"/>
      </noscript>
    </>
  );
}