"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ApplyPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const handleApply = (e: any) => {
    e.preventDefault();
    setLoading(true);

    const formData = {
      id: Date.now(),
      name: e.target.name.value,
      mobile: e.target.mobile.value,
      city: e.target.city.value,
      country: "General Inquiry",
      trade: "Website Application",
      date: new Date().toLocaleString(),
      status: "New"
    };

    // === পরিবর্তন: ডাটা এখন 'fbLeads' এ সেভ হবে ===
    const existingLeads = JSON.parse(localStorage.getItem("fbLeads") || "[]");
    localStorage.setItem("fbLeads", JSON.stringify([formData, ...existingLeads]));

    setTimeout(() => {
      router.push("/apply/success");
    }, 1500);
  };

  return (
    <main className="bg-white min-h-screen">
      <Navbar />
      <section className="py-16 px-6 md:py-24">
        <div className="max-w-xl mx-auto bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
          <div className="bg-blue-600 p-8 text-center text-white">
            <h1 className="text-3xl font-extrabold mb-2">Apply Now</h1>
            <p className="opacity-90">Start your international career journey today</p>
          </div>
          
          <form onSubmit={handleApply} className="p-8 space-y-6">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Full Name *</label>
              <input required name="name" type="text" className="w-full px-5 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition bg-gray-50" placeholder="Enter your full name" />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">Mobile Number *</label>
              <input required name="mobile" type="tel" className="w-full px-5 py-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-blue-500 outline-none transition bg-gray-50" placeholder="01xxxxxxxxx" />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-2 ml-1">City Name *</label>
              <input required name="city" type="text" className="w-full px-5 py-3 rounded-xl border border-gray-100 focus:ring-2 focus:ring-blue-500 outline-none transition bg-gray-50" placeholder="e.g. Dhaka, Sylhet" />
            </div>

            <button disabled={loading} type="submit" className="w-full bg-blue-600 text-white font-bold py-4 rounded-xl hover:bg-blue-700 transition shadow-xl shadow-blue-100 flex items-center justify-center gap-2 active:scale-95">
              {loading ? "Processing..." : "Submit Application"}
            </button>
          </form>
        </div>
      </section>
      <Footer />
    </main>
  );
}