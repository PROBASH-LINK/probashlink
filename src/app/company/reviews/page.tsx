"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";

export default function ReviewsPage() {
  
  // === ১৫টি ভিডিও রিভিও ডাটাবেস ===
  // ইউটিউব লিংক থেকে শুধু ID টা নিবেন। 
  // যেমন: https://www.youtube.com/watch?v=LXb3EKWsInQ -> এখানে ID হলো LXb3EKWsInQ
  
  const videoReviews = [
    { id: 1, name: "Rahim Uddin", role: "Construction in Saudi Arabia", videoId: "yikJ1Oi1FKY", feedback: "Al Islah helped me get my visa in just 2 months." },
    { id: 2, name: "Karim Sheikh", role: "Driver in Dubai", videoId: "RSEVSEMT7oQ", feedback: "Very transparent process. No hidden charges." },
    { id: 3, name: "Sumon Khan", role: "Factory Worker in Malaysia", videoId: "mdHWneYgVgU", feedback: "I am happily working in Malaysia now." },
    { id: 4, name: "Alim Mia", role: "Chef in Qatar", videoId: "nUn1UNjMxHo", feedback: "Great service and friendly staff." },
    { id: 5, name: "Jamal Hossain", role: "Cleaner in Singapore", videoId: "H9D4IC7HWAQ", feedback: "Got my flight within 45 days." },
    { id: 6, name: "Hasan Mahmud", role: "Agriculture in Italy", videoId: "PGkaW4V4Abc", feedback: "Seasonal visa process was smooth." },
    { id: 7, name: "Rubel Ahmed", role: "Mason in Oman", videoId: "k6qReDlO0fw", feedback: "Best agency for Middle East visa." }, // New ID placeholder
    { id: 8, name: "Sohag Gazi", role: "Waiter in Bahrain", videoId: "qtSQauCB_vA", feedback: "Received my visa faster than expected." }, // New ID placeholder
    { id: 9, name: "Biplob Das", role: "Electrician in Kuwait", videoId: "gy4-7IqRBC0", feedback: "They provided proper training before flight." }, // New ID placeholder
    { id: 10, name: "Nasir Uddin", role: "Plumber in Saudi Arabia", videoId: "QOBiQZWHk2w", feedback: "Honest and reliable agency." }, // New ID placeholder
    { id: 11, name: "Fahad Islam", role: "Store Keeper in Dubai", videoId: "mrd2v_tswXA", feedback: "Highly recommended for skilled jobs." }, // New ID placeholder
    { id: 12, name: "Rafiqul Islam", role: "Gardener in Maldives", videoId: "H9D4IC7HWAQ", feedback: "Low cost and fast service." }, // New ID placeholder
    { id: 13, name: "Mominul Haque", role: "Welder in South Korea", videoId: "mdHWneYgVgU", feedback: "EPS process guidance was excellent." }, // New ID placeholder
    { id: 14, name: "Tariqul Islam", role: "Delivery Rider in Romania", videoId: "qtSQauCB_vA", feedback: "Europe visa success with Al Islah." }, // New ID placeholder
    { id: 15, name: "Aminul Islam", role: "Factory Worker in Poland", videoId: "k6qReDlO0fw", feedback: "Trustworthy partner for Europe migration." }, // New ID placeholder
  ];

  return (
    <main className="bg-slate-50 min-h-screen font-sans text-slate-800">
      <Navbar />
      
      {/* === Hero Section === */}
      <section className="relative text-center py-24 px-6 overflow-hidden">
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-20 right-10 w-72 h-72 bg-blue-100 rounded-full blur-3xl opacity-40"></div>
            <div className="absolute bottom-20 left-10 w-80 h-80 bg-green-100 rounded-full blur-3xl opacity-40"></div>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="bg-blue-100 text-blue-700 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-6 inline-block shadow-sm">
                Client Testimonials
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-slate-900 mb-6 leading-tight">
              Success Stories & <br/> <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">Video Reviews</span>
            </h1>
            <p className="text-slate-500 text-lg md:text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
              See what our happy clients say about our visa processing and recruitment services. Real people, real stories.
            </p>
        </div>
      </section>

      {/* === Video Gallery Section === */}
      <section className="max-w-7xl mx-auto px-6 pb-24">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {videoReviews.map((review) => (
            <div key={review.id} className="bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col group h-full">
              
              {/* Video Frame */}
              <div className="relative w-full h-56 bg-black group-hover:opacity-95 transition">
                <iframe 
                  className="w-full h-full"
                  src={`https://www.youtube.com/embed/${review.videoId}`}
                  title={review.name}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                ></iframe>
              </div>

              {/* Client Info */}
              <div className="p-6 flex-grow flex flex-col justify-between">
                <div className="mb-4">
                    <div className="flex items-center gap-1 mb-3">
                        {[...Array(5)].map((_, i) => (
                            <svg key={i} className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
                        ))}
                    </div>
                    <p className="text-slate-600 italic text-sm leading-relaxed relative pl-3 border-l-4 border-blue-200">
                        "{review.feedback}"
                    </p>
                </div>
                
                <div className="border-t border-slate-100 pt-4 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold text-lg">
                        {review.name.charAt(0)}
                    </div>
                    <div>
                        <h3 className="font-bold text-slate-800 text-base">{review.name}</h3>
                        <p className="text-blue-600 text-xs font-bold uppercase tracking-wide">{review.role}</p>
                    </div>
                </div>
              </div>

            </div>
          ))}
        </div>
      </section>

      {/* === Why Trust Us? === */}
      <section className="bg-white py-24 px-6 border-t border-slate-100">
        <div className="max-w-6xl mx-auto text-center">
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-16">Why People Trust Us?</h2>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
                {/* Card 1 */}
                <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:bg-blue-50 hover:border-blue-100 transition duration-300 group">
                    <div className="text-5xl mb-4 transform group-hover:scale-110 transition duration-300">📜</div>
                    <div className="font-bold text-slate-800 text-lg mb-1">Govt. Approved</div>
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">RL-1628 License</div>
                </div>

                {/* Card 2 */}
                <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:bg-green-50 hover:border-green-100 transition duration-300 group">
                    <div className="text-5xl mb-4 transform group-hover:scale-110 transition duration-300">✈️</div>
                    <div className="font-bold text-slate-800 text-lg mb-1">100% Success</div>
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Visa Processing</div>
                </div>

                {/* Card 3 */}
                <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:bg-purple-50 hover:border-purple-100 transition duration-300 group">
                    <div className="text-5xl mb-4 transform group-hover:scale-110 transition duration-300">🤝</div>
                    <div className="font-bold text-slate-800 text-lg mb-1">No Hidden Cost</div>
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">Transparent Deal</div>
                </div>

                {/* Card 4 */}
                <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:bg-orange-50 hover:border-orange-100 transition duration-300 group">
                    <div className="text-5xl mb-4 transform group-hover:scale-110 transition duration-300">🕒</div>
                    <div className="font-bold text-slate-800 text-lg mb-1">Fast Processing</div>
                    <div className="text-xs text-slate-500 font-medium uppercase tracking-wider">On-time Flight</div>
                </div>
            </div>
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}