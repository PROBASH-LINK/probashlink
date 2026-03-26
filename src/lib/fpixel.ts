// ফাইল পাথ: src/lib/fpixel.ts

export const FB_PIXEL_ID_1 = process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID_1 || "1641599363872631";
export const FB_PIXEL_ID_2 = process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID_2 || "2338733503264523";

// পেজ ভিউ ইভেন্ট (দুটি পিক্সেলেই যাবে)
export const pageview = () => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    (window as any).fbq("track", "PageView");
  }
};

// কাস্টম ইভেন্ট (যেমন: Apply, Lead, Purchase - এটিও দুটিতেই যাবে)
export const event = (name: string, options = {}) => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    (window as any).fbq("track", name, options);
  }
};