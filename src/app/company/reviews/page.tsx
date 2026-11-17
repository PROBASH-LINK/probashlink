"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";

export default function ReviewsPage() {
  // 🎯 ফেসবুক ভিডিও/রিলস ডাটাবেস
  const videoReviews = [
    {
      id: 1,
      name: "Rahim Uddin",
      role: "Construction • Saudi Arabia",
      fbUrl: "https://www.facebook.com/reel/2478601065988621",
      feedback: "Al Islah helped me get my visa in just 2 months. 100% genuine and safe process."
    },
    {
      id: 2,
      name: "Karim Sheikh",
      role: "Professional Driver • Dubai",
      fbUrl: "https://www.facebook.com/reel/1432209271503314",
      feedback: "Very transparent process. No hidden charges at all. Highly satisfied!"
    },
    {
      id: 3,
      name: "Sumon Khan",
      role: "Factory Worker • Malaysia",
      fbUrl: "https://www.facebook.com/reel/955881917426876",
      feedback: "I am happily working in Malaysia now. Thank you Al Islah team for your support."
    },
    {
      id: 4,
      name: "Alim Mia",
      role: "Chef • Qatar",
      fbUrl: "https://www.facebook.com/reel/1573932997045943",
      feedback: "Great service and very friendly staff. They guided me at every single step."
    },
    {
      id: 5,
      name: "Jamal Hossain",
      role: "Cleaner • Singapore",
      fbUrl: "https://www.facebook.com/reel/26576357748724130",
      feedback: "Got my flight within 45 days. Their processing speed is unbelievable."
    },
    {
      id: 6,
      name: "Hasan Mahmud",
      role: "Agriculture • Italy",
      fbUrl: "https://www.facebook.com/reel/1714102453360366",
      feedback: "My Europe seasonal visa process was totally smooth and stress-free."
    },
    {
      id: 7,
      name: "Rubel Ahmed",
      role: "Mason • Oman",
      fbUrl: "https://www.facebook.com/reel/1343057544422407",
      feedback: "Undoubtedly the most reliable agency for Middle East work permits."
    },
    {
      id: 8,
      name: "Sohag Gazi",
      role: "Hospitality • Bahrain",
      fbUrl: "https://www.facebook.com/reel/2415540232264753",
      feedback: "Received my visa much faster than expected. Honest guidance throughout."
    },
    {
      id: 9,
      name: "Biplob Das",
      role: "Electrician • Kuwait",
      fbUrl: "https://www.facebook.com/reel/27818862184434655",
      feedback: "They provided proper pre-departure briefing and trade test support."
    },
    {
      id: 10,
      name: "Nasir Uddin",
      role: "Plumber • Saudi Arabia",
      fbUrl: "https://www.facebook.com/reel/2478601065988621",
      feedback: "No false promises. Whatever they committed in the beginning, they delivered."
    },
    {
      id: 11,
      name: "Fahad Islam",
      role: "Store Keeper • Dubai",
      fbUrl: "https://www.facebook.com/reel/1432209271503314",
      feedback: "Highly recommended for skilled category jobs and official documentation."
    },
    {
      id: 12,
      name: "Rafiqul Islam",
      role: "Gardener • Maldives",
      fbUrl: "https://www.facebook.com/reel/955881917426876",
      feedback: "Budget-friendly processing cost and direct employer interview support."
    },
    {
      id: 13,
      name: "Mominul Haque",
      role: "Welder • South Korea",
      fbUrl: "https://www.facebook.com/reel/1573932997045943",
      feedback: "The visa paperwork guidance for South Korea was top-notch and accurate."
    },
    {
      id: 14,
      name: "Tariqul Islam",
      role: "Delivery Rider • Romania",
      fbUrl: "https://www.facebook.com/reel/26576357748724130",
      feedback: "My European dream came true only because of Al Islah International."
    },
    {
      id: 15,
      name: "Aminul Islam",
      role: "Factory Worker • Poland",
      fbUrl: "https://www.facebook.com/reel/1714102453360366",
      feedback: "Trustworthy partner for Europe migration. Always recommend them to everyone."
    },
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800 relative overflow-x-hidden">
      <Navbar />

      {/* 🎯 Background Dot Pattern */}
      <div
        className="absolute top-0 left-0 w-full h-full opacity-35 pointer-events-none z-0"
        style={{ backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)', backgroundSize: '24px 24px' }}
      />

      {/* === Hero Section (Navbar এর নিচে পর্যাপ্ত স্পেসসহ) === */}
      <section className="relative text-center pt-28 pb-10 sm:pt-32 sm:pb-12 md:pt-40 md:pb-16 px-4 sm:px-6 z-10">
        <div className="max-w-4xl mx-auto">
          {/* Badge */}
          <span className="text-ink-blue-700 font-bold tracking-wider uppercase text-xs print:text-[11px] sm:text-xs md:text-sm bg-surface-blue-50 border border-line-blue-200/60 px-3.5 py-1.5 rounded-full inline-block mb-4 shadow-sm">
            Al Islah Success Stories
          </span>

          {/* Title */}
          <h1 className="text-2xl sm:text-4xl md:text-5xl lg:text-6xl font-extrabold text-ink-gray-900 mb-4 sm:mb-6 leading-tight">
            Real People, Real Journeys & <br className="hidden sm:inline" />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
              Verified Video Reviews
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-xs sm:text-sm md:text-base lg:text-lg text-ink-gray-600 max-w-2xl mx-auto leading-relaxed px-2">
            Discover how AL ISLAH INTERNATIONAL is transforming lives by delivering 100% safe, fast, and transparent global employment opportunities.
          </p>
        </div>
      </section>

      {/* === Video Gallery Section === */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 md:pb-24 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {videoReviews.map((review) => (
            <div
              key={review.id}
              className="bg-surface-white rounded-2xl sm:rounded-3xl overflow-hidden shadow-md hover:shadow-xl border border-line-slate-100 sm:border-2 sm:border-white hover:border-line-blue-100 transition-all duration-300 flex flex-col group"
            >
              {/* 🎯 Facebook Reel/Video Box (Square 1:1 Aspect Ratio) */}
              <div className="relative w-full aspect-square bg-black overflow-hidden flex items-center justify-center">
                <iframe
                  src={`https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(review.fbUrl)}&show_text=false`}
                  className="w-full h-full border-0 absolute inset-0 object-cover"
                  allowFullScreen={true}
                  loading="lazy"
                  allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                ></iframe>
              </div>

              {/* 🎯 Client Feedback Details */}
              <div className="p-4 sm:p-5 md:p-6 flex flex-col justify-between flex-grow bg-surface-white">
                <div>
                  {/* Rating Stars */}
                  <div className="flex items-center gap-1 mb-2.5">
                    {[...Array(5)].map((_, i) => (
                      <svg key={i} className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-ink-amber-800 fill-current" viewBox="0 0 20 20">
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                      </svg>
                    ))}
                    <span className="text-xs print:text-[11px] sm:text-xs font-bold text-ink-slate-600 ml-1.5">5.0</span>
                  </div>

                  {/* Feedback Quote */}
                  <p className="text-ink-slate-600 text-xs sm:text-sm leading-relaxed italic relative pl-3 border-l-2 border-blue-400">
                    &quot;{review.feedback}&quot;
                  </p>
                </div>

                {/* Client Profile */}
                <div className="border-t border-line-slate-100 pt-3.5 mt-4 sm:pt-4 sm:mt-5 flex items-center gap-3">
                  <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-action-blue-600 to-action-indigo-500 text-white font-bold text-sm sm:text-base flex items-center justify-center shadow-sm shrink-0">
                    {review.name.charAt(0)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-ink-gray-900 text-sm sm:text-base leading-tight truncate">
                      {review.name}
                    </h3>
                    <p className="text-ink-blue-700 text-xs print:text-[11px] sm:text-xs font-semibold uppercase tracking-wider mt-0.5 truncate">
                      {review.role}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* === Why People Trust Us Section (Mobile Optimized Grid) === */}
      <section className="bg-surface-white py-14 sm:py-16 md:py-20 px-4 sm:px-6 border-t border-line-slate-200/60 relative z-10">
        <div className="max-w-6xl mx-auto text-center">
          <span className="text-ink-blue-700 font-bold tracking-wider uppercase text-xs print:text-[11px] sm:text-xs bg-surface-blue-50 px-3 py-1 rounded-full">
            Our Commitment
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-ink-gray-900 mt-2 mb-10 sm:mb-14">
            Why Thousands Choose Al Islah?
          </h2>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-5 md:gap-8">
            <div className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl bg-surface-slate-50 border border-line-slate-100 hover:bg-surface-blue-50/40 hover:border-line-blue-200 transition duration-300">
              <div className="text-3xl sm:text-4xl md:text-5xl mb-2 sm:mb-3">📜</div>
              <div className="font-bold text-ink-gray-900 text-sm sm:text-base md:text-lg mb-0.5">Govt. Approved</div>
              <div className="text-xs print:text-[10px] sm:text-xs text-ink-gray-500 font-medium uppercase tracking-wider">RL-1628 License</div>
            </div>

            <div className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl bg-surface-slate-50 border border-line-slate-100 hover:bg-surface-green-50/40 hover:border-line-green-200 transition duration-300">
              <div className="text-3xl sm:text-4xl md:text-5xl mb-2 sm:mb-3">✈️</div>
              <div className="font-bold text-ink-gray-900 text-sm sm:text-base md:text-lg mb-0.5">100% Success</div>
              <div className="text-xs print:text-[10px] sm:text-xs text-ink-gray-500 font-medium uppercase tracking-wider">Visa Processing</div>
            </div>

            <div className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl bg-surface-slate-50 border border-line-slate-100 hover:bg-surface-purple-50/40 hover:border-line-purple-200 transition duration-300">
              <div className="text-3xl sm:text-4xl md:text-5xl mb-2 sm:mb-3">🤝</div>
              <div className="font-bold text-ink-gray-900 text-sm sm:text-base md:text-lg mb-0.5">No Hidden Cost</div>
              <div className="text-xs print:text-[10px] sm:text-xs text-ink-gray-500 font-medium uppercase tracking-wider">Transparent Deal</div>
            </div>

            <div className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl bg-surface-slate-50 border border-line-slate-100 hover:bg-surface-orange-50/40 hover:border-line-orange-200 transition duration-300">
              <div className="text-3xl sm:text-4xl md:text-5xl mb-2 sm:mb-3">🕒</div>
              <div className="font-bold text-ink-gray-900 text-sm sm:text-base md:text-lg mb-0.5">Fast Processing</div>
              <div className="text-xs print:text-[10px] sm:text-xs text-ink-gray-500 font-medium uppercase tracking-wider">On-time Flight</div>
            </div>
          </div>
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}
