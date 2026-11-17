"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Link from "next/link";

export default function EuropePage() {
  // ইউরোপের দেশগুলোর তালিকা (অপরিবর্তিত)
  const countries = [
    {
      name: "Romania",
      icon: "🇷🇴",
      desc: "Delivery & Construction",
      slug: "romania",
      color: "text-ink-blue-700"
    },
    {
      name: "Italy",
      icon: "🇮🇹",
      desc: "Agriculture & Seasonal",
      slug: "italy",
      color: "text-ink-green-700"
    },
    {
      name: "Poland",
      icon: "🇵🇱",
      desc: "Factory & Packing",
      slug: "poland",
      color: "text-ink-red-600"
    },
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* === Hero Section === */}
      <section className="relative py-24 px-6 text-center overflow-hidden">
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full bg-surface-blue-50/50 pointer-events-none"></div>
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-surface-blue-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-72 h-72 bg-surface-indigo-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="text-ink-blue-700 font-bold uppercase tracking-widest text-xs mb-4 block bg-surface-blue-100 w-fit mx-auto px-3 py-1 rounded-full">
                EU & Schengen Zone
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-ink-slate-900 mb-6 leading-tight">
              Europe <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">Opportunities</span>
            </h1>
            <p className="text-ink-slate-500 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              Start your career in Europe with our trusted work permit and visa services. Secure a better future with high-standard living.
            </p>
        </div>
      </section>

      {/* === Cards Section === */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {countries.map((country, index) => (
            <Link
              key={index}
              href={`/services/${country.slug}`}
              className="block h-full group"
            >
              <div className="bg-surface-white p-8 rounded-2xl shadow-sm border border-line-slate-100 hover:shadow-2xl hover:border-line-blue-200 transition-all duration-300 transform hover:-translate-y-2 h-full flex flex-col justify-between relative overflow-hidden">

                {/* Decorative Element */}
                <div className="absolute top-0 right-0 w-24 h-24 bg-surface-slate-50 rounded-bl-full -mr-12 -mt-12 transition-all group-hover:bg-surface-blue-50"></div>

                <div className="relative z-10">
                  {/* আইকন / পতাকা */}
                  <div className="text-7xl mb-6 transform group-hover:scale-110 transition duration-500 drop-shadow-sm flex justify-center md:justify-start">
                    {country.icon}
                  </div>

                  {/* দেশের নাম */}
                  <h3 className="font-bold text-ink-slate-900 text-2xl mb-2 group-hover:text-ink-blue-700 transition-colors">
                    {country.name}
                  </h3>

                  {/* বিবরণ */}
                  <p className="text-sm text-ink-slate-500 font-medium bg-surface-slate-50 inline-block px-3 py-1 rounded-lg border border-line-slate-100">
                    {country.desc}
                  </p>
                </div>

                {/* অ্যাকশন বাটন */}
                <div className="mt-8 pt-6 border-t border-line-slate-100 flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider ${country.color}`}>View Jobs</span>
                    <div className="w-10 h-10 rounded-full bg-surface-slate-50 flex items-center justify-center text-ink-slate-600 group-hover:bg-action-blue-600 group-hover:text-white transition-all duration-300 shadow-sm">
                        <svg className="w-5 h-5 transform group-hover:translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                        </svg>
                    </div>
                </div>

              </div>
            </Link>
          ))}
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}
