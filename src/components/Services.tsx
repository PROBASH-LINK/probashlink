"use client";

import Link from 'next/link';
import Image from 'next/image';

const Services = () => {

  const services = [
    {
      title: "Middle East",
      desc: "Saudi Arabia, Kuwait, Qatar, Oman & more.",
      color: "bg-surface-orange-50",
      image: "/images/me.png",
      href: "/services/middleeast"
    },
    {
      title: "Asia Pacific",
      desc: "Malaysia, Singapore, South Korea & more.",
      color: "bg-surface-green-50",
      image: "/images/as.png",
      href: "/services/asia"
    },
    {
      title: "Europe",
      desc: "Italy, Romania, Poland & Eastern Europe.",
      color: "bg-surface-blue-50",
      image: "/images/eu.png",
      href: "/services/europe"
    },
  ];

  // স্ট্যাটিক দেশের তালিকা (Laos যুক্ত করা হয়েছে)
  const countries = [
    { name: "Saudi Arabia", flag: "🇸🇦", slug: "saudi-arabia" },
    { name: "Malaysia", flag: "🇲🇾", slug: "malaysia" },
    { name: "Laos", flag: "🇱🇦", slug: "laos" }, // <--- Laos Added Here
    { name: "Romania", flag: "🇷🇴", slug: "romania" },
    { name: "Qatar", flag: "🇶🇦", slug: "qatar" },
    { name: "Kuwait", flag: "🇰🇼", slug: "kuwait" },
    { name: "Oman", flag: "🇴🇲", slug: "oman" },
    { name: "Dubai (UAE)", flag: "🇦🇪", slug: "uae" },
    { name: "Singapore", flag: "🇸🇬", slug: "singapore" },
    { name: "Poland", flag: "🇵🇱", slug: "poland" },
    { name: "South Korea", flag: "🇰🇷", slug: "south-korea" },
    { name: "Mauritius", flag: "🇲🇺", slug: "mauritius" },
    { name: "Croatia", flag: "🇭🇷", slug: "croatia" },
  ];

  return (
    <section className="bg-surface-white py-20 px-4 md:px-6 border-b border-line-gray-100 font-sans">

      <div className="max-w-7xl mx-auto">

        {/* Section Header */}
        <div className="text-center mb-16 max-w-3xl mx-auto">
          <span className="text-ink-blue-700 font-bold tracking-wider uppercase text-xs md:text-sm bg-surface-blue-50 px-3 py-1 rounded-full">
            Our Key Destinations
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-ink-gray-900 mt-4 mb-4">
            Connecting You to the World
          </h2>
          <p className="text-ink-gray-500 text-sm md:text-base leading-relaxed">
            We specialize in manpower processing for major hubs across the Middle East, Asia, and Europe. Choose your destination.
          </p>
        </div>

        {/* Service Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-20">
          {services.map((service, index) => (
            <Link
              key={index}
              href={service.href}
              className="block h-full group"
            >
              <div className="flex flex-col items-center text-center p-8 bg-surface-white rounded-2xl border border-line-gray-100 shadow-sm hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 h-full relative overflow-hidden">
                <div className={`absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-transparent via-surface-gray-200 to-transparent opacity-50`}></div>
                <div className={`w-32 h-32 ${service.color} rounded-full mb-6 p-2 flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform duration-500`}>
                    <div className="w-full h-full rounded-full overflow-hidden relative border-4 border-white shadow-sm">
                      <Image
                        src={service.image}
                        alt={service.title}
                        fill
                        className="object-cover"
                      />
                    </div>
                </div>
                <h3 className="text-2xl font-bold text-ink-gray-800 mb-3 group-hover:text-ink-blue-600 transition-colors">
                  {service.title}
                </h3>
                <p className="text-ink-gray-500 mb-8 font-medium text-sm leading-relaxed px-4">
                  {service.desc}
                </p>
                <div className="mt-auto">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-ink-blue-700 bg-surface-blue-50 px-6 py-2 rounded-full group-hover:bg-action-blue-600 group-hover:text-white transition-all duration-300">
                    View Countries <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>

        {/* Countries List (Static) */}
        <div className="bg-surface-gray-50 rounded-3xl p-8 md:p-12 text-center border border-line-gray-100">
          <p className="text-sm font-bold text-ink-gray-600 mb-8 uppercase tracking-widest">
            We are recruiting for
          </p>

          <div className="flex flex-wrap justify-center gap-3 md:gap-4">
            {countries.map((country, index) => (
              <Link
                key={index}
                href={`/companies/${country.slug}`}
                className="group flex items-center gap-2 bg-surface-white px-4 py-2.5 rounded-xl border border-line-gray-200 shadow-sm hover:border-line-blue-300 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
              >
                <span className="text-xl group-hover:scale-110 transition-transform">{country.flag}</span>
                <span className="text-sm font-bold text-ink-gray-700 group-hover:text-ink-blue-700 transition-colors">
                  {country.name}
                </span>
              </Link>
            ))}
          </div>
        </div>

      </div>

    </section>
  );
};

export default Services;
