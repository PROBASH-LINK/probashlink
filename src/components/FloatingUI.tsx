"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase"; // ডাটাবেস কানেকশন ইম্পোর্ট করা হলো

const FloatingUI = () => {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const[staffPhones, setStaffPhones] = useState<string[]>([]); // স্টাফদের নাম্বার রাখার স্টেট

  // === ১. লগইন চেক এবং স্টাফ নাম্বার ফেচ করা ===
  useEffect(() => {
    // লগইন চেক
    const user = localStorage.getItem("currentUser");
    if (user) {
      setIsLoggedIn(true);
    } else {
      setIsLoggedIn(false);
    }

    // ডাটাবেস থেকে স্টাফদের নাম্বার ফেচ করা
    const fetchStaffPhones = async () => {
        const { data } = await supabase
            .from('staff_list')
            .select('phone')
            .not('phone', 'is', null) // যাদের নাম্বার আছে শুধু তাদেরটাই আনবে
            .neq('phone', ''); 

        if (data && data.length > 0) {
            // ডাটাবেস থেকে পাওয়া নাম্বারগুলো লিস্টে সেভ করা
            const phones = data.map(item => item.phone);
            setStaffPhones(phones);
        }
    };
    fetchStaffPhones();
  },[]);

// === ২. ডাইনামিক র‍্যান্ডম WhatsApp ক্লিক হ্যান্ডলার ===
  const handleWhatsAppClick = () => {
    let selectedNumber = "09647160160";

    if (staffPhones.length > 0) {
        const randomIndex = Math.floor(Math.random() * staffPhones.length);
        let rawPhone = staffPhones[randomIndex].replace(/\D/g, "");

        if (rawPhone.startsWith("0")) rawPhone = "88" + rawPhone;
        if (!rawPhone.startsWith("880")) rawPhone = "880" + rawPhone;
        
        selectedNumber = rawPhone;
    }

    // === আপডেট করা সুন্দর মেসেজ টেমপ্লেট ===
    const message = encodeURIComponent(
        "আসসালামু আলাইকুম।\nআমি আপনাদের ওয়েবসাইট ভিজিট করে অত্যন্ত মুগ্ধ। আপনাদের মাধ্যমে বিদেশে যাওয়ার প্রসেসিং সম্পর্কে আমি কিছু বিস্তারিত তথ্য জানতে চাচ্ছি।\nদয়া করে আমাকে একটু সময় দিলে উপকৃত হতাম। ধন্যবাদ।"
    );
    
    const url = `https://wa.me/${selectedNumber}?text=${message}`;
    window.open(url, '_blank');
  };

  return (
    <>
      {/* বাম পাশের Arrow (সবসময় থাকবে) */}
      <button 
        onClick={() => router.back()} 
        className="fixed left-2 sm:left-4 top-1/2 transform -translate-y-1/2 z-50 bg-white/80 backdrop-blur-sm text-gray-800 p-2 sm:p-3 rounded-full shadow-lg border border-gray-100 hover:bg-white hover:scale-110 transition duration-300"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
        </svg>
      </button>

      {/* ডান পাশের Arrow (সবসময় থাকবে) */}
      <button 
        onClick={() => router.forward()} 
        className="fixed right-2 sm:right-4 top-1/2 transform -translate-y-1/2 z-50 bg-white/80 backdrop-blur-sm text-gray-800 p-2 sm:p-3 rounded-full shadow-lg border border-gray-100 hover:bg-white hover:scale-110 transition duration-300"
      >
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5 sm:w-6 sm:h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
      </button>

      {/* === ২. কন্ডিশনাল WhatsApp বাটন === */}
      {/* যদি isLoggedIn false হয়, তবেই এটি দেখাবে */}
      {!isLoggedIn && (
        <button 
          onClick={handleWhatsAppClick}
          className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-50 animate-bounce hover:animate-none transition-all duration-300 hover:scale-110"
        >
          <div className="bg-[#25D366] w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center shadow-2xl border-4 border-white">
            <svg xmlns="http://www.w3.org/2000/svg" width="30" height="30" viewBox="0 0 24 24" fill="white" className="sm:w-[35px] sm:h-[35px]">
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
            </svg>
          </div>
        </button>
      )}
    </>
  );
};

export default FloatingUI;