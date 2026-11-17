"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Link from "next/link";

export default function MiddleEastPage() {
  // মধ্যপ্রাচ্যের দেশগুলোর তালিকা (অপরিবর্তিত)
  const countries = [
    {
      name: "Saudi Arabia",
      icon: "🇸🇦",
      desc: "Construction & Oil Gas",
      slug: "saudi-arabia"
    },
    {
      name: "Dubai (UAE)",
      icon: "🇦🇪",
      desc: "Hospitality & Sales",
      slug: "dubai"
    },
    {
      name: "Qatar",
      icon: "🇶🇦",
      desc: "Infrastructure & Driver",
      slug: "qatar"
    },
    {
      name: "Oman",
      icon: "🇴🇲",
      desc: "Technician & Labor",
      slug: "oman"
    },
    {
      name: "Kuwait",
      icon: "🇰🇼",
      desc: "Maintenance & Oil",
      slug: "kuwait"
    },
    {
      name: "Bahrain",
      icon: "🇧🇭",
      desc: "Factory & Construction",
      slug: "bahrain"
    },
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* === Hero Section === */}
      <section className="relative py-24 px-6 text-center overflow-hidden">
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full bg-surface-orange-50/50 pointer-events-none"></div>
        <div className="absolute -top-20 -right-20 w-96 h-96 bg-surface-orange-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
        <div className="absolute -bottom-20 -left-20 w-72 h-72 bg-surface-yellow-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="text-ink-orange-800 font-bold uppercase tracking-widest text-xs mb-4 block bg-surface-orange-100 w-fit mx-auto px-3 py-1 rounded-full">
                Gulf Region
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-ink-slate-900 mb-6 leading-tight">
              Middle East <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-500 to-amber-600">Opportunities</span>
            </h1>
            <p className="text-ink-slate-500 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              Explore guaranteed visa and job placement services for top countries in the Middle East. Trusted by thousands for over a decade.
            </p>
        </div>
      </section>

      {/* === Cards Section === */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          {countries.map((country, index) => (
            <Link
              key={index}
              href={`/services/${country.slug}`}
              className="block h-full group"
            >
              <div className="bg-surface-white p-8 rounded-2xl shadow-sm border border-line-slate-100 hover:shadow-2xl hover:border-line-orange-200 transition-all duration-300 transform hover:-translate-y-2 h-full flex flex-col justify-between relative overflow-hidden">

                {/* Decorative Blob on Hover */}
                <div className="absolute top-0 right-0 w-32 h-32 bg-surface-orange-50 rounded-bl-full -mr-16 -mt-16 transition-all group-hover:bg-surface-orange-100"></div>

                <div className="relative z-10">
                  {/* আইকন / পতাকা */}
                  <div className="text-7xl mb-6 transform group-hover:scale-110 transition duration-500 drop-shadow-sm">
                    {country.icon}
                  </div>

                  {/* দেশের নাম */}
                  <h3 className="font-bold text-ink-slate-900 text-2xl mb-2 group-hover:text-ink-orange-800 transition-colors">
                    {country.name}
                  </h3>

                  {/* বিবরণ */}
                  <p className="text-sm text-ink-slate-500 font-medium bg-surface-slate-50 inline-block px-3 py-1 rounded-lg border border-line-slate-100">
                    {country.desc}
                  </p>
                </div>

                {/* অ্যাকশন বাটন */}
                <div className="mt-8 pt-6 border-t border-line-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-ink-slate-600 uppercase tracking-wider">Explore Jobs</span>
                    <div className="w-10 h-10 rounded-full bg-surface-orange-50 flex items-center justify-center text-ink-orange-800 group-hover:bg-action-orange-600 group-hover:text-white transition-all duration-300 shadow-sm">
                        <svg className="w-5 h-5 transform group-hover:rotate-45 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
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
