"use client";

import Link from 'next/link';
import Image from 'next/image';

const Services = () => {
  // ১. কার্ডের তথ্য এবং ছবির পাথ আপডেট করা হয়েছে
  const services = [
    { 
      title: "Middle East", 
      desc: "Saudi Arabia, Kuwait", 
      color: "bg-orange-50", 
      image: "/images/me.jpeg", // মিডল ইস্ট ছবি
      href: "/services/middleeast"
    },
    { 
      title: "Asia", 
      desc: "Malaysia, Cambodia", 
      color: "bg-green-50", 
      image: "/images/as.jpeg", // এশিয়া ছবি
      href: "/services/asia"
    },
    { 
      title: "Europe", 
      desc: "Lithuania, Brunei", 
      color: "bg-blue-50", 
      image: "/images/eu.jpeg", // ইউরোপ ছবি
      href: "/services/europe"
    },
  ];

  const countries = [
    { name: "Saudi Arabia", flag: "🇸🇦", slug: "saudi-arabia" },
    { name: "Dubai (UAE)", flag: "🇦🇪", slug: "dubai" },
    { name: "Qatar", flag: "🇶🇦", slug: "qatar" },
    { name: "Oman", flag: "🇴🇲", slug: "oman" },
    { name: "Kuwait", flag: "🇰🇼", slug: "kuwait" },
    { name: "Bahrain", flag: "🇧🇭", slug: "bahrain" },
    { name: "Malaysia", flag: "🇲🇾", slug: "malaysia" },
    { name: "Singapore", flag: "🇸🇬", slug: "singapore" },
    { name: "South Korea", flag: "🇰🇷", slug: "south-korea" },
    { name: "Maldives", flag: "🇲🇻", slug: "maldives" },
    { name: "Brunei", flag: "🇧🇳", slug: "brunei" },
    { name: "Italy", flag: "🇮🇹", slug: "italy" },
    { name: "Romania", flag: "🇷🇴", slug: "romania" },
    { name: "Poland", flag: "🇵🇱", slug: "poland" },
  ];

  return (
    <section className="bg-white pb-16 md:pb-20 px-4 md:px-6">
      
      {/* সার্ভিস কার্ড গ্রিড */}
      <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8 mb-16">
        {services.map((service, index) => (
          <Link 
            key={index} 
            href={service.href} 
            className="block h-full group"
          >
            <div className="flex flex-col items-center text-center p-6 md:p-8 bg-white rounded-xl border border-gray-100 hover:border-blue-200 hover:shadow-xl transition cursor-pointer h-full relative overflow-hidden">
              
              {/* ইমোজি এর বদলে এখন ছবি বসানো হয়েছে */}
              <div className={`w-24 h-24 md:w-32 md:h-32 ${service.color} rounded-full mb-4 md:mb-6 flex items-center justify-center overflow-hidden transition duration-500 group-hover:scale-110`}>
                  <Image 
                    src={service.image} 
                    alt={service.title} 
                    width={128} 
                    height={128} 
                    className="w-full h-full object-cover"
                  />
              </div>
              
              <h3 className="text-xl md:text-2xl font-bold text-gray-900 mb-2">{service.title}</h3>
              <p className="text-gray-500 mb-4 md:mb-6 font-medium text-sm md:text-base">{service.desc}</p>
              
              <span className="text-[#0091ff] font-bold text-sm flex items-center gap-1 mt-auto group-hover:gap-2 transition-all">
                Learn more <span>→</span>
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* দেশের তালিকা (আগের মতোই রেসপন্সিভ) */}
      <div className="text-center max-w-6xl mx-auto border-t border-gray-100 pt-10">
        <p className="text-xs md:text-sm font-bold text-gray-400 mb-8 uppercase tracking-widest text-center">
          Trusted Recruitment Partner in
        </p>
        <div className="flex flex-wrap justify-center gap-x-6 gap-y-4 md:gap-x-10 md:gap-y-6 items-center">
          {countries.map((country, index) => (
            <Link 
              key={index} 
              href={`/companies/${country.slug}`} 
              className="flex items-center gap-2 opacity-80 hover:opacity-100 transition duration-300 hover:scale-105 transform cursor-pointer z-10"
            >
              <span className="text-xl md:text-2xl">{country.flag}</span>
              <span className="text-sm md:text-xl font-bold text-gray-600 hover:text-blue-600 transition">
                {country.name}
              </span>
            </Link>
          ))}
        </div>
      </div>
      
    </section>
  );
};

export default Services;