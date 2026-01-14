export const FB_PIXEL_ID = process.env.NEXT_PUBLIC_FACEBOOK_PIXEL_ID;

// পেজ ভিউ ইভেন্ট (প্রতিটি পেজ লোডে ফায়ার হবে)
export const pageview = () => {
  if (typeof window !== "undefined") {
    (window as any).fbq("track", "PageView");
  }
};

// কাস্টম ইভেন্ট (যেমন: Apply, Lead, Purchase)
export const event = (name: string, options = {}) => {
  if (typeof window !== "undefined") {
    (window as any).fbq("track", name, options);
  }
};