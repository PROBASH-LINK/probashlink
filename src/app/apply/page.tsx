"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase"; // Supabase কানেকশন ইম্পোর্ট

export default function ApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleApply = async (e: any) => {
    e.preventDefault();
    setLoading(true);

    // ১. ফর্ম থেকে ডাটা নেওয়া
    const formData = {
      name: e.target.name.value,
      mobile: e.target.mobile.value,
      city: e.target.city.value,
      country: "General Inquiry", // ডিফল্ট তথ্য
      trade: "Website Application", // ডিফল্ট তথ্য
      status: "New",
      source: "apply" // এটি FB Lead পেজে ডাটা দেখানোর জন্য আইডেন্টিফায়ার
    };

    try {
      // ২. Supabase ডাটাবেসে ডাটা ইনসার্ট করা
      const { error } = await supabase
        .from('leads')
        .insert([formData]);

      if (error) {
        throw error;
      }

      // ৩. সফল হলে সাকসেস পেজে রিডাইরেক্ট করা
      router.push("/apply/success");
      
    } catch (error: any) {
      alert("Error submitting application: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="bg-white min-h-screen">
      <Navbar />
      
      {/* মেইন সেকশন */}
      <section className="py-16 px-6 md:py-24">
        <div className="max-w-xl mx-auto bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden transition-all duration-500 hover:shadow-blue-100">
          
          {/* কার্ড হেডার */}
          <div className="bg-blue-600 p-8 text-center text-white">
            <h1 className="text-3xl md:text-4xl font-extrabold mb-2">Apply Now</h1>
            <p className="opacity-90 text-sm md:text-base">Start your international career journey today</p>
          </div>
          
          {/* ফর্ম */}
          <form onSubmit={handleApply} className="p-8 space-y-6">
            {/* Full Name */}
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Full Name *</label>
              <input 
                required 
                name="name" 
                type="text" 
                className="w-full px-5 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition bg-gray-50 text-gray-700" 
                placeholder="Enter your full name" 
              />
            </div>

            {/* Mobile Number */}
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Mobile Number *</label>
              <input 
                required 
                name="mobile" 
                type="tel" 
                className="w-full px-5 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition bg-gray-50 text-gray-700" 
                placeholder="01xxxxxxxxx" 
              />
            </div>

            {/* City Name */}
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">City Name *</label>
              <input 
                required 
                name="city" 
                type="text" 
                className="w-full px-5 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition bg-gray-50 text-gray-700" 
                placeholder="e.g. Dhaka, Chittagong" 
              />
            </div>

            {/* Submit Button */}
            <button 
              disabled={loading} 
              type="submit" 
              className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition shadow-xl shadow-blue-100 flex items-center justify-center gap-2 active:scale-95 disabled:bg-gray-400"
            >
              {loading ? (
                <>
                  <span className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></span>
                  Processing...
                </>
              ) : (
                "Submit Application"
              )}
            </button>
            
            <p className="text-center text-[10px] text-gray-400 uppercase font-semibold">
                Trusted by thousands of workers worldwide
            </p>
          </form>
        </div>
      </section>

      <Footer />
    </main>
  );
}