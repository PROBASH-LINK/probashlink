"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";

export default function ReviewsPage() {
  // === ১৫টি ভিডিও রিভিও ডাটাবেস ===
  // আপনি পরে আসল ভিডিও আইডিগুলো বসিয়ে নেবেন
  const videoReviews = [
    { id: 1, name: "Rahim Uddin", role: "Construction in Saudi Arabia", videoId: "LXb3EKWsInQ", feedback: "Al Islah helped me get my visa in just 2 months." },
    { id: 2, name: "Karim Sheikh", role: "Driver in Dubai", videoId: "ScMzIvxBSi4", feedback: "Very transparent process. No hidden charges." },
    { id: 3, name: "Sumon Khan", role: "Factory Worker in Malaysia", videoId: "9xwazD5SyVg", feedback: "I am happily working in Malaysia now." },
    { id: 4, name: "Alim Mia", role: "Chef in Qatar", videoId: "ysz5S6PUM-U", feedback: "Great service and friendly staff." },
    { id: 5, name: "Jamal Hossain", role: "Cleaner in Singapore", videoId: "jNQXAC9IVRw", feedback: "Got my flight within 45 days." },
    { id: 6, name: "Hasan Mahmud", role: "Agriculture in Italy", videoId: "M7lc1UVf-VE", feedback: "Seasonal visa process was smooth." },
    { id: 7, name: "Rubel Ahmed", role: "Mason in Oman", videoId: "LXb3EKWsInQ", feedback: "Best agency for Middle East visa." },
    { id: 8, name: "Sohag Gazi", role: "Waiter in Bahrain", videoId: "ScMzIvxBSi4", feedback: "Received my visa faster than expected." },
    { id: 9, name: "Biplob Das", role: "Electrician in Kuwait", videoId: "9xwazD5SyVg", feedback: "They provided proper training before flight." },
    { id: 10, name: "Nasir Uddin", role: "Plumber in Saudi Arabia", videoId: "ysz5S6PUM-U", feedback: "Honest and reliable agency." },
    { id: 11, name: "Fahad Islam", role: "Store Keeper in Dubai", videoId: "jNQXAC9IVRw", feedback: "Highly recommended for skilled jobs." },
    { id: 12, name: "Rafiqul Islam", role: "Gardener in Maldives", videoId: "M7lc1UVf-VE", feedback: "Low cost and fast service." },
    { id: 13, name: "Mominul Haque", role: "Welder in South Korea", videoId: "LXb3EKWsInQ", feedback: "EPS process guidance was excellent." },
    { id: 14, name: "Tariqul Islam", role: "Delivery Rider in Romania", videoId: "ScMzIvxBSi4", feedback: "Europe visa success with Al Islah." },
    { id: 15, name: "Aminul Islam", role: "Factory Worker in Poland", videoId: "9xwazD5SyVg", feedback: "Trustworthy partner for Europe migration." },
  ];

  return (
    <main className="bg-white min-h-screen font-sans">
      <Navbar />
      
      {/* === Hero Section === */}
      <section className="text-center py-20 px-6 bg-blue-50">
        <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
          Success Stories & Video Reviews
        </h1>
        <p className="text-gray-500 text-lg max-w-2xl mx-auto">
          See what our happy clients say about our visa processing and recruitment services. Real people, real stories.
        </p>
      </section>

      {/* === Video Gallery Section (Grid 3 Columns) === */}
      <section className="max-w-7xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {videoReviews.map((review) => (
            <div key={review.id} className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-2xl transition duration-300 flex flex-col h-full">
              
              {/* Video Frame */}
              <div className="relative w-full h-56 bg-black">
                <iframe 
                  className="w-full h-full"
                  src={`https://www.youtube.com/embed/${review.videoId}`}
                  title={review.name}
                  frameBorder="0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                ></iframe>
              </div>

              {/* Client Info */}
              <div className="p-6 flex-grow flex flex-col justify-between">
                <div>
                    <div className="flex items-center gap-1 mb-2 text-yellow-500 text-sm">
                        ★★★★★
                    </div>
                    <p className="text-gray-600 italic mb-4 text-sm leading-relaxed">
                        "{review.feedback}"
                    </p>
                </div>
                <div className="border-t border-gray-100 pt-4 mt-auto">
                    <h3 className="font-bold text-gray-900 text-lg">{review.name}</h3>
                    <p className="text-blue-600 text-sm font-medium">{review.role}</p>
                </div>
              </div>

            </div>
          ))}
        </div>
      </section>

      {/* === Why Trust Us? (White Background) === */}
      <section className="bg-white text-gray-900 py-20 px-6 text-center border-t border-gray-100">
        <h2 className="text-3xl font-bold mb-12">Why Trust Us?</h2>
        <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
            
            {/* Card 1 */}
            <div className="p-8 border border-gray-200 rounded-2xl hover:shadow-lg transition bg-gray-50">
                <div className="text-5xl mb-4">📜</div>
                <div className="font-bold text-xl mb-1">Govt. Approved</div>
                <div className="text-sm text-gray-500">RL-1628 License</div>
            </div>

            {/* Card 2 */}
            <div className="p-8 border border-gray-200 rounded-2xl hover:shadow-lg transition bg-gray-50">
                <div className="text-5xl mb-4">✈️</div>
                <div className="font-bold text-xl mb-1">100% Success</div>
                <div className="text-sm text-gray-500">Visa Processing</div>
            </div>

            {/* Card 3 */}
            <div className="p-8 border border-gray-200 rounded-2xl hover:shadow-lg transition bg-gray-50">
                <div className="text-5xl mb-4">🤝</div>
                <div className="font-bold text-xl mb-1">No Hidden Cost</div>
                <div className="text-sm text-gray-500">Transparent Deal</div>
            </div>

            {/* Card 4 */}
            <div className="p-8 border border-gray-200 rounded-2xl hover:shadow-lg transition bg-gray-50">
                <div className="text-5xl mb-4">🕒</div>
                <div className="font-bold text-xl mb-1">Fast Processing</div>
                <div className="text-sm text-gray-500">On-time Flight</div>
            </div>

        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}