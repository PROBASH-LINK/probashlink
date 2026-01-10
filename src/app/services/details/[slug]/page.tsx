"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams } from "next/navigation";
import { useState } from "react";

// === ডাটাবেস: প্রতিটি ট্রেডের বিস্তারিত তথ্য ===

const jobDetails: any = {
  // 1. Food Delivery Bike
  "food-delivery-bike": {
    title: "Food Delivery Bike Rider",
    heroImage: "🏍️",
    description: "Delivery riders needed for top food delivery apps like Talabat, HungerStation, and Jahez. Bike license is mandatory.",
    salary: "1,200 - 1,800 + Commission",
    currency: "SAR / AED",
    dutyHours: "10-12 Hours",
    requirements: ["Valid Motorbike License", "Basic English Knowledge", "Age: 21-35 Years", "Clean Criminal Record", "Smartphone usage skill"],
    benefits: ["Free Accommodation", "Medical Insurance", "Bike & Fuel Provided", "Sim Card & Data", "Yearly Vacation"]
  },
  // 2. Food Delivery Car
  "food-delivery-car": {
    title: "Car Delivery Driver",
    heroImage: "🚗",
    description: "Car drivers required for parcel and food delivery. Must have a valid driving license from GCC or Home Country.",
    salary: "1,800 - 2,500",
    currency: "SAR / AED",
    dutyHours: "10 Hours",
    requirements: ["Valid Car License", "GPS Navigation Skill", "Age: 23-40 Years", "Basic Arabic/English"],
    benefits: ["Car Provided", "Fuel Allowance", "Accommodation", "Medical & Iqama"]
  },
  // 3. Indoor Cleaner
  "indoor-cleaner": {
    title: "Indoor Cleaner (Shopping Mall / Office)",
    heroImage: "🧹",
    description: "Cleaning staff needed for luxury shopping malls, airports, and corporate offices. Easy work environment.",
    salary: "1,000 - 1,200",
    currency: "Basic Salary",
    dutyHours: "8 Hours + Overtime",
    requirements: ["Physically Fit", "Age: 21-35 Years", "Hardworking", "No experience required"],
    benefits: ["Free Food", "Free Accommodation", "Transport Provided", "2 Year Contract"]
  },
  // 4. Hospital Cleaner
  "hospital-cleaner": {
    title: "Hospital Cleaner / Ward Boy",
    heroImage: "🏥",
    description: "Urgent hiring for government and private hospitals. Responsibilities include cleaning wards and helping patients.",
    salary: "1,100 - 1,400",
    currency: "Basic Salary",
    dutyHours: "8 Hours",
    requirements: ["Hygiene awareness", "Age: 21-38 Years", "Respectful behavior"],
    benefits: ["Duty Meal", "Accommodation", "Medical Insurance", "Weekly Off"]
  },
  // 5. Petrol Pump
  "petrol-pump": {
    title: "Petrol Pump Attendant",
    heroImage: "⛽",
    description: "Fuel station attendants needed for filling fuel and managing station store. Tips available.",
    salary: "1,000 - 1,200 + Tips",
    currency: "Basic Salary",
    dutyHours: "10 Hours",
    requirements: ["Basic Math skill", "Honest & Active", "Age: 20-30 Years"],
    benefits: ["Accommodation", "Tips earning", "Flexible Shifts", "Uniform Provided"]
  },
  // 6. Construction
  "construction-worker": {
    title: "General Construction Worker",
    heroImage: "🏗️",
    description: "Construction helpers, masons, and steel fixers needed for mega projects.",
    salary: "1,200 - 1,600",
    currency: "Basic + OT",
    dutyHours: "8 Hours + Overtime",
    requirements: ["Physically Strong", "Previous experience preferred", "Age: 20-45 Years"],
    benefits: ["Overtime Payment", "Accommodation", "Transport", "Safety Gear Provided"]
  },
  // 7. Factory Worker
  "factory-worker": {
    title: "Factory Worker / Packaging",
    heroImage: "🏭",
    description: "Work in food, plastic, or aluminum factories. Packing, sorting, and machine operating jobs.",
    salary: "1,100 - 1,500",
    currency: "Basic Salary",
    dutyHours: "8 - 10 Hours",
    requirements: ["Fast hands", "Focus on work", "Age: 18-35 Years"],
    benefits: ["Free Food", "Accommodation", "Air Ticket", "Bonus available"]
  },
  // 8. Restaurant
  "restaurant-worker": {
    title: "Restaurant Crew / Waiter",
    heroImage: "🍽️",
    description: "Waiters, kitchen helpers, and cleaners needed for fast food chains and restaurants.",
    salary: "1,200 - 1,800",
    currency: "Basic + Food",
    dutyHours: "10 Hours",
    requirements: ["Good hygiene", "Polite behavior", "English speaking is a plus"],
    benefits: ["Free Duty Meal", "Tips", "Accommodation", "Uniform"]
  },
  // 9. Coffee Shop
  "coffee-shop": {
    title: "Barista / Tea Boy",
    heroImage: "☕",
    description: "Staff needed for coffee shops and office tea service. Must know how to make coffee/tea.",
    salary: "1,400 - 1,800",
    currency: "Basic Salary",
    dutyHours: "9 Hours",
    requirements: ["Clean personality", "Experience preferred", "Good communication"],
    benefits: ["Free Drinks/Food", "Tips", "Comfortable environment"]
  },
  // 10. Barber
  "barber": {
    title: "Professional Barber",
    heroImage: "💈",
    description: "Experienced barbers needed for high-end salons. Percentage based income also available.",
    salary: "1,500 - 2,500",
    currency: "Salary or %",
    dutyHours: "10 Hours",
    requirements: ["3+ Years Experience", "Skill in modern cuts", "Cleanliness"],
    benefits: ["High Tips", "Commission", "Accommodation"]
  },
  // 11. Tailor
  "tailor": {
    title: "Master Tailor / Sewing",
    heroImage: "🧵",
    description: "Skilled tailors needed for ladies and gents fashion shops.",
    salary: "1,500 - 2,200",
    currency: "Piece Rate / Salary",
    dutyHours: "10 Hours",
    requirements: ["Cutting & Sewing skill", "Embroidery is a plus", "Experience required"],
    benefits: ["Overtime", "Piece rate bonus", "Accommodation"]
  },
  // 12. Residential Hotel
  "residential-hotel-worker": {
    title: "Hotel Housekeeping",
    heroImage: "🏨",
    description: "Room cleaning and guest service for hotels.",
    salary: "1,200 - 1,600",
    currency: "Basic Salary",
    dutyHours: "9 Hours",
    requirements: ["Good English", "Presentable look"],
    benefits: ["Good Tips", "Free Food", "Luxury Accommodation"]
  },
  // 13. Warehouse Worker
  "warehouse-worker": {
    title: "Warehouse Helper",
    heroImage: "📦",
    description: "Loading, unloading, and sorting goods.",
    salary: "1,200 - 1,500",
    currency: "Basic Salary",
    dutyHours: "10 Hours",
    requirements: ["Physical strength", "Basic reading skill"],
    benefits: ["Overtime available", "Transport", "Accommodation"]
  },
  // 14. Free Visa
  "free-visa": {
    title: "Free Visa (Amil Idia)",
    heroImage: "✈️",
    description: "Work anywhere you want. Sponsorship transfer services available.",
    salary: "Variable",
    currency: "Depends on Job",
    dutyHours: "Flexible",
    requirements: ["Passport Validity", "Initial Fee Payment"],
    benefits: ["Freedom to work", "Higher earning potential"]
  },
  // Default
  "default": {
    title: "General Job Opportunity",
    heroImage: "💼",
    description: "Contact us for more details about this specific trade.",
    salary: "Negotiable",
    currency: "Standard",
    dutyHours: "8 Hours",
    requirements: ["Valid Passport"],
    benefits: ["Visa Processing"]
  }
};

export default function JobDetailsPage() {
  const params = useParams();
  const slug = params.slug as string;
  const data = jobDetails[slug] || jobDetails["default"];

  // State for Modal
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Country List for Dropdown
  const countryList = [
    "Saudi Arabia", "Dubai (UAE)", "Qatar", "Oman", "Kuwait", "Bahrain",
    "Malaysia", "Singapore", "South Korea", "Maldives", "Brunei",
    "Italy", "Romania", "Poland"
  ];

  // WhatsApp Numbers
  const whatsappNumbers = [
    "8801901883400", "8801901883401", "8801901883402", "8801901883403", "8801901883404",
    "8801901883405", "8801901883406", "8801901883407", "8801901883408", "8801901883409",
    "8801901883410", "8801901883411", "8801901883412", "8801901883413", "8801901883414",
    "8801901883415", "8801901883416", "8801901883417", "8801901883418", "8801901883419"
  ];

  // WhatsApp Handler
  const handleWhatsAppChat = () => {
    const randomIndex = Math.floor(Math.random() * whatsappNumbers.length);
    const selectedNumber = whatsappNumbers[randomIndex];
    const message = `Hello, I am interested in applying for the *${data.title}* position. Please guide me.`;
    window.open(`https://wa.me/${selectedNumber}?text=${encodeURIComponent(message)}`, '_blank');
  };

  // === ফর্ম সাবমিট হ্যান্ডলার (লোকাল স্টোরেজ সহ) ===
  const handleFormSubmit = (e: any) => {
    e.preventDefault();
    const form = e.target;

    // ১. নতুন লিড অবজেক্ট তৈরি
    const newLead = {
      id: Date.now(),
      name: form.name.value,
      mobile: form.mobile.value,
      address: form.address.value,
      country: form.country.value, // ড্রপডাউন থেকে সিলেক্ট করা দেশ
      trade: data.title, // পেজের জবের নাম
      company: "Direct Apply", // যেহেতু কোম্পানি পেজ নয়, তাই ডিফল্ট নাম
      date: new Date().toLocaleString(),
      status: "New"
    };

    // ২. আগের লিডগুলো এনে নতুনটি যোগ করা
    const existingLeads = JSON.parse(localStorage.getItem("agentLeads") || "[]");
    const updatedLeads = [newLead, ...existingLeads];
    localStorage.setItem("agentLeads", JSON.stringify(updatedLeads));

    // ৩. সাকসেস মেসেজ ও পপআপ বন্ধ
    alert(`Application Submitted Successfully for ${data.title}! We will contact you soon.`);
    setIsModalOpen(false);
  };

  return (
    <main className="bg-white min-h-screen relative">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-blue-50 pt-24 pb-16 px-6 text-center">
        <div className="w-24 h-24 bg-white rounded-full mx-auto flex items-center justify-center text-5xl shadow-md mb-6">
            {data.heroImage}
        </div>
        <h1 className="text-3xl md:text-5xl font-bold text-gray-900 mb-4">
            {data.title}
        </h1>
        <p className="text-xl text-gray-500 max-w-2xl mx-auto mb-8">
            {data.description}
        </p>
        
        <div className="inline-block bg-white border border-blue-100 px-8 py-4 rounded-xl shadow-sm">
            <p className="text-sm text-gray-400 uppercase tracking-wide font-bold">Estimated Salary</p>
            <p className="text-3xl font-extrabold text-[#0091ff] mt-1">{data.salary}</p>
            <p className="text-xs text-gray-500">{data.currency} / Month</p>
        </div>
      </section>

      {/* Details Grid */}
      <section className="max-w-5xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
            {/* Requirements */}
            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-lg">
                <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                    ✅ Requirements
                </h3>
                <ul className="space-y-4">
                    {data.requirements.map((req: string, index: number) => (
                        <li key={index} className="flex items-start gap-3 text-gray-600">
                            <span className="w-6 h-6 bg-green-100 text-green-600 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">✓</span>
                            {req}
                        </li>
                    ))}
                </ul>
            </div>

            {/* Benefits */}
            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-lg">
                <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                    🎁 Benefits & Perks
                </h3>
                <ul className="space-y-4">
                    <li className="flex items-start gap-3 text-gray-600">
                        <span className="w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">⏰</span>
                        Duty Hours: {data.dutyHours}
                    </li>
                    {data.benefits.map((ben: string, index: number) => (
                        <li key={index} className="flex items-start gap-3 text-gray-600">
                            <span className="w-6 h-6 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center flex-shrink-0 text-xs font-bold">★</span>
                            {ben}
                        </li>
                    ))}
                </ul>
            </div>
        </div>
      </section>

      {/* Apply Section */}
      <section className="bg-[rgb(255,255,255)] text-gray-900 py-20 px-6 text-center border-t border-gray-100">
        <h2 className="text-3xl font-bold mb-6">Interested in this Job?</h2>
        <p className="text-gray-600 mb-8 max-w-xl mx-auto">
            Our team will help you with the visa process, medical, and flight ticket. Contact us today to apply.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
            
            {/* Apply Button -> Modal */}
            <button 
                onClick={() => setIsModalOpen(true)}
                className="bg-[#0091ff] text-white px-8 py-4 rounded-xl text-lg font-bold hover:bg-blue-600 transition shadow-lg shadow-blue-200"
            >
                Apply for Visa
            </button>
            
            {/* WhatsApp Button -> Random Chat */}
            <button 
                onClick={handleWhatsAppChat}
                className="bg-[#25D366] text-white px-8 py-4 rounded-xl text-lg font-bold hover:bg-[#20b858] transition shadow-lg shadow-green-200 flex items-center justify-center gap-2"
            >
                <span>💬</span> Chat on WhatsApp
            </button>
        </div>
      </section>

      {/* === MODAL FORM === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl relative">
            
            {/* Close Button */}
            <button 
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 z-10 text-white bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 flex items-center justify-center transition"
            >
              ✕
            </button>

            {/* Header */}
            <div className="bg-blue-600 p-6 text-white text-center">
                <h2 className="text-xl font-bold">Apply for {data.title}</h2>
                <p className="text-sm opacity-90">Fill the form to start your process</p>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
                
                {/* Name */}
                <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Full Name</label>
                    <input required name="name" type="text" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="Your Name" />
                </div>

                {/* Mobile */}
                <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Mobile Number</label>
                    <input required name="mobile" type="tel" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="01xxxxxxxxx" />
                </div>

                {/* Address */}
                <div>
                    <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Address</label>
                    <input required name="address" type="text" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm" placeholder="District / Thana" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    {/* Country Selector */}
                    <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Preferred Country</label>
                        <select required name="country" className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm bg-white">
                            <option value="">Select Country</option>
                            {countryList.map((c, i) => (
                                <option key={i} value={c}>{c}</option>
                            ))}
                        </select>
                    </div>

                    {/* Trade (Auto-filled) */}
                    <div>
                        <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Applying For</label>
                        <input readOnly type="text" value={data.title} className="w-full px-4 py-2 border rounded-lg bg-gray-100 text-gray-500 text-sm cursor-not-allowed" />
                    </div>
                </div>

                {/* Submit Actions */}
                <div className="flex gap-3 pt-2">
                    <button 
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="flex-1 bg-gray-100 text-gray-700 py-3 rounded-lg font-bold hover:bg-gray-200 transition text-sm"
                    >
                        Cancel
                    </button>
                    <button 
                        type="submit"
                        className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition shadow-lg text-sm"
                    >
                        Submit Request
                    </button>
                </div>
            </form>

          </div>
        </div>
      )}

      <CTA />
      <Footer />
    </main>
  );
}