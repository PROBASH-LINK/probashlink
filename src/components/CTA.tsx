"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase"; // ডাটাবেস ইম্পোর্ট

const CTA = () => {
  const [staffPhones, setStaffPhones] = useState<string[]>([]);

  // === ডাটাবেস থেকে স্টাফদের নাম্বার ফেচ করা ===
  useEffect(() => {
    const fetchStaffPhones = async () => {
        const { data } = await supabase
            .from('staff_list')
            .select('phone')
            .not('phone', 'is', null) // যাদের নাম্বার আছে শুধু তাদেরটাই আনবে
            .neq('phone', ''); 

        if (data && data.length > 0) {
            const phones = data.map(item => item.phone);
            setStaffPhones(phones);
        }
    };
    fetchStaffPhones();
  },[]);

  // ১. ডাইনামিক কল ফাংশন (Database Data)
  const handleBookCall = () => {
    try {
      let selectedNumber = "8801964716016"; // ডিফল্ট অফিস নাম্বার

      if (staffPhones.length > 0) {
          const randomIndex = Math.floor(Math.random() * staffPhones.length);
          let rawPhone = staffPhones[randomIndex].replace(/\D/g, ""); 
          if (rawPhone.startsWith("0")) rawPhone = "88" + rawPhone;
          if (!rawPhone.startsWith("880")) rawPhone = "880" + rawPhone;
          selectedNumber = rawPhone;
      }

      window.location.href = `tel:+${selectedNumber}`;
    } catch (error) {
      console.error("Call failed:", error);
    }
  };

  // ২. ডাইনামিক WhatsApp ফাংশন (Database Data)
  const handleWhatsAppChat = () => {
    try {
      let selectedNumber = "09647160160"; // ডিফল্ট অফিস নাম্বার

      if (staffPhones.length > 0) {
          const randomIndex = Math.floor(Math.random() * staffPhones.length);
          let rawPhone = staffPhones[randomIndex].replace(/\D/g, ""); 
          if (rawPhone.startsWith("0")) rawPhone = "88" + rawPhone;
          if (!rawPhone.startsWith("880")) rawPhone = "880" + rawPhone;
          selectedNumber = rawPhone;
      }

      const message = encodeURIComponent(
        "আসসালামু আলাইকুম।\nআমি আপনাদের ওয়েবসাইট ভিজিট করে অত্যন্ত মুগ্ধ। আপনাদের মাধ্যমে বিদেশে যাওয়ার প্রসেসিং সম্পর্কে আমি কিছু বিস্তারিত তথ্য জানতে চাচ্ছি।\nদয়া করে আমাকে একটু সময় দিলে উপকৃত হতাম। ধন্যবাদ।"
      );
      
      window.open(`https://wa.me/${selectedNumber}?text=${message}`, '_blank');
    } catch (error) {
      console.error("WhatsApp failed:", error);
    }
  };

  return (
    <section className="relative py-20 overflow-hidden bg-slate-50 font-sans">
      
      {/* Background Decor Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden z-0 pointer-events-none">
        <div className="absolute -top-24 -left-24 w-96 h-96 bg-blue-100 rounded-full blur-3xl opacity-50"></div>
        <div className="absolute top-1/2 right-0 w-64 h-64 bg-purple-100 rounded-full blur-3xl opacity-50"></div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative z-10">
        <div className="text-center max-w-3xl mx-auto">
          
          {/* Trust Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-50 border border-blue-100 mb-8 shadow-sm animate-fade-in-up">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-blue-500"></span>
            </span>
            <span className="text-xs md:text-sm font-bold text-blue-700 uppercase tracking-wide">
              RL-1628 Approved Agency
            </span>
          </div>

          {/* Main Headline */}
          <h2 className="text-3xl md:text-5xl font-extrabold text-gray-900 mb-6 leading-tight tracking-tight">
            Ready to Start Your Journey? <br className="hidden md:block"/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
              Let's Make It Happen! ✈️
            </span>
          </h2>

          <p className="text-gray-500 text-base md:text-lg mb-10 leading-relaxed">
            Your trusted partner for safe migration. We ensure a transparent, legal, and hassle-free process for your dream career abroad.
          </p>
        </div>

        {/* Feature Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {/* Card 1 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
            <div className="w-14 h-14 bg-blue-50 rounded-xl flex items-center justify-center text-3xl mb-4 group-hover:bg-blue-600 group-hover:text-white transition-colors duration-300">
              🚀
            </div>
            <h4 className="font-bold text-gray-900 text-lg mb-2">Fast Processing</h4>
            <p className="text-sm text-gray-500">Complete visa & flight arrangement within 30 days.</p>
          </div>

          {/* Card 2 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
            <div className="w-14 h-14 bg-green-50 rounded-xl flex items-center justify-center text-3xl mb-4 group-hover:bg-green-600 group-hover:text-white transition-colors duration-300">
              💰
            </div>
            <h4 className="font-bold text-gray-900 text-lg mb-2">Zero Advance</h4>
            <p className="text-sm text-gray-500">Pay service charges only after successful visa processing.</p>
          </div>

          {/* Card 3 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
            <div className="w-14 h-14 bg-purple-50 rounded-xl flex items-center justify-center text-3xl mb-4 group-hover:bg-purple-600 group-hover:text-white transition-colors duration-300">
              📜
            </div>
            <h4 className="font-bold text-gray-900 text-lg mb-2">100% Legal</h4>
            <p className="text-sm text-gray-500">Written agreement on stamp paper for your security.</p>
          </div>

          {/* Card 4 */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group">
            <div className="w-14 h-14 bg-orange-50 rounded-xl flex items-center justify-center text-3xl mb-4 group-hover:bg-orange-500 group-hover:text-white transition-colors duration-300">
              🎧
            </div>
            <h4 className="font-bold text-gray-900 text-lg mb-2">24/7 Support</h4>
            <p className="text-sm text-gray-500">Dedicated team to guide you from registration to flight.</p>
          </div>
        </div>

        {/* Action Buttons Section */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 relative z-20">
          <button 
            onClick={handleBookCall}
            className="group relative w-full sm:w-auto overflow-hidden rounded-xl bg-blue-600 px-8 py-4 text-white shadow-lg transition-all hover:bg-blue-700 hover:shadow-blue-200 active:scale-95"
          >
            <div className="relative flex items-center justify-center gap-2 font-bold text-lg">
              <span className="text-2xl animate-pulse">📞</span> 
              <span>Call For Details</span>
            </div>
          </button>
          
          <button 
            onClick={handleWhatsAppChat}
            className="group w-full sm:w-auto rounded-xl bg-white border-2 border-green-500 px-8 py-4 text-green-600 shadow-sm transition-all hover:bg-green-50 hover:shadow-md active:scale-95"
          >
            <div className="flex items-center justify-center gap-2 font-bold text-lg">
              <span className="text-2xl">💬</span>
              <span>Chat on WhatsApp</span>
            </div>
          </button>
        </div>

        {/* Footer Note */}
        <p className="text-center text-xs text-gray-400 mt-8">
          By contacting us, you agree to our terms of service. Our team is available 10 AM - 8 PM.
        </p>

      </div>
    </section>
  );
};

export default CTA;