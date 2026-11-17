"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import Link from "next/link";

export default function AsiaPage() {
  // এশিয়ার দেশগুলোর তালিকা
  const countries = [
    {
      name: "Malaysia",
      icon: "🇲🇾",
      desc: "Factory & Plantation",
      slug: "malaysia",
      color: "text-ink-blue-600"
    },
    {
      name: "Singapore",
      icon: "🇸🇬",
      desc: "Construction & Shipyard",
      slug: "singapore",
      color: "text-ink-red-600"
    },
    {
      name: "South Korea",
      icon: "🇰🇷",
      desc: "Manufacturing (EPS)",
      slug: "south-korea",
      color: "text-ink-blue-800"
    },
    {
      name: "Maldives",
      icon: "🇲🇻",
      desc: "Resort & Hospitality",
      slug: "maldives",
      color: "text-ink-teal-600"
    },
    {
      name: "Brunei",
      icon: "🇧🇳",
      desc: "Oil & Construction",
      slug: "brunei",
      color: "text-ink-yellow-600"
    },
    {
      name: "Laos",
      icon: "🇱🇦",
      desc: "Construction & Agriculture",
      slug: "laos",
      color: "text-ink-red-600"
    },
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* === Hero Section === */}
      <section className="relative py-24 px-6 text-center overflow-hidden">
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full bg-surface-green-50/50 pointer-events-none"></div>
        <div className="absolute -top-20 -left-20 w-96 h-96 bg-surface-green-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
        <div className="absolute bottom-0 right-0 w-72 h-72 bg-surface-emerald-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="text-ink-green-800 font-bold uppercase tracking-widest text-xs mb-4 block bg-surface-green-100 w-fit mx-auto px-3 py-1 rounded-full">
                Eastern Horizons
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-ink-slate-900 mb-6 leading-tight">
              Asia <span className="text-transparent bg-clip-text bg-gradient-to-r from-green-500 to-teal-600">Opportunities</span>
            </h1>
            <p className="text-ink-slate-500 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
              Secure high-paying jobs in top Asian countries with guaranteed visa processing. Build a prosperous future closer to home.
            </p>
        </div>
      </section>

      {/* === Cards Section === */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {countries.map((country, index) => (
            <Link
              key={index}
              href={`/services/${country.slug}`}
              className="block h-full group"
            >
              <div className="bg-surface-white p-8 rounded-2xl shadow-sm border border-line-slate-100 hover:shadow-2xl hover:border-line-green-200 transition-all duration-300 transform hover:-translate-y-2 h-full flex flex-col justify-between relative overflow-hidden">

                {/* Decorative Element */}
                <div className="absolute top-0 right-0 w-24 h-24 bg-surface-green-50 rounded-bl-full -mr-12 -mt-12 transition-all group-hover:bg-surface-green-100"></div>

                <div className="relative z-10">
                  {/* আইকন / পতাকা */}
                  <div className="text-7xl mb-6 transform group-hover:scale-110 transition duration-500 drop-shadow-sm flex justify-center md:justify-start">
                    {country.icon}
                  </div>

                  {/* দেশের নাম */}
                  <h3 className="font-bold text-ink-slate-900 text-2xl mb-2 group-hover:text-ink-green-700 transition-colors">
                    {country.name}
                  </h3>

                  {/* বিবরণ */}
                  <p className="text-sm text-ink-slate-500 font-medium bg-surface-slate-50 inline-block px-3 py-1 rounded-lg border border-line-slate-100">
                    {country.desc}
                  </p>
                </div>

                {/* অ্যাকশন বাটন */}
                <div className="mt-8 pt-6 border-t border-line-slate-100 flex items-center justify-between">
                    <span className={`text-xs font-bold uppercase tracking-wider text-ink-green-800`}>View Jobs</span>
                    <div className="w-10 h-10 rounded-full bg-surface-green-50 flex items-center justify-center text-ink-green-700 group-hover:bg-action-green-600 group-hover:text-white transition-all duration-300 shadow-sm">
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
