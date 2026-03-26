// ফাইল পাথ: src/lib/fpixel.ts

export const FB_PIXEL_ID_1 = "1641599363872631";
export const FB_PIXEL_ID_2 = "2338733503264523";
export const FB_PIXEL_ID_3 = "1198150932505868";
export const FB_PIXEL_ID_4 = "921083354060778";

// পেজ ভিউ ইভেন্ট (৪টিতেই পাঠানো হচ্ছে)
export const pageview = () => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    (window as any).fbq('trackSingle', FB_PIXEL_ID_1, 'PageView');
    (window as any).fbq('trackSingle', FB_PIXEL_ID_2, 'PageView');
    (window as any).fbq('trackSingle', FB_PIXEL_ID_3, 'PageView');
    (window as any).fbq('trackSingle', FB_PIXEL_ID_4, 'PageView');
  }
};

// কাস্টম ইভেন্ট (Lead, Apply - ৪টিতেই ফায়ার হবে)
export const event = (name: string, options = {}) => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    (window as any).fbq('trackSingle', FB_PIXEL_ID_1, name, options);
    (window as any).fbq('trackSingle', FB_PIXEL_ID_2, name, options);
    (window as any).fbq('trackSingle', FB_PIXEL_ID_3, name, options);
    (window as any).fbq('trackSingle', FB_PIXEL_ID_4, name, options);
  }
};