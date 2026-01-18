"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useParams, useSearchParams } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase"; 

// === ডাটাবেস: আগের মতোই সব ডাটা অপরিবর্তিত থাকবে ===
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

  // === LAOS JOBS (New Added) ===
  
  // 15. Solar Installation (Laos)
  "solar-installation": {
    title: "Solar Installation Worker",
    heroImage: "☀️",
    description: "URGENT RECRUITMENT for Green Energy Project. Hiring skilled and unskilled workers for a reputed Solar Installation Company in Laos.",
    salary: "400 USD",
    currency: "Approx. 50,000 BDT",
    dutyHours: "10 Hours + OT",
    requirements: [
      "Original Passport",
      "4x Passport Size Photos (White BG)",
      "Skilled or Unskilled",
      "Physically Fit"
    ],
    benefits: [
      "Free Accommodation",
      "1-Month Work Permit Sticker Visa",
      "Flight within 30 days",
      "Processing Time: 1 Month",
      "Food: Self-catering"
    ]
  },

  // 16. Construction Worker (Laos)
  "construction-laos": {
    title: "Civil Construction Worker",
    heroImage: "🏗️",
    description: "HIRING NOW: A golden opportunity to work in the rapidly developing construction sector of Laos. Fast processing and transparent service for Infrastructure Development projects.",
    salary: "400 USD",
    currency: "Approx. 50,000 BDT",
    dutyHours: "10 Hours + High OT",
    requirements: [
      "Original Passport",
      "4 copies of passport-size photos (White BG)",
      "Physically Fit for Construction",
      "Hardworking Attitude"
    ],
    benefits: [
      "Free Company Accommodation",
      "1-Month Work Permit Sticker Visa",
      "Flight within 30 days",
      "Fast Track Processing (1 Month)",
      "Food: Self-catering"
    ]
  },

  // 17. Gold and Coal Miner (Laos)
  "gold-coal-miner": {
    title: "Gold & Coal Miner",
    heroImage: "⛏️",
    description: "RECRUITMENT NOTICE: Urgent hiring for major mineral-rich mining projects in Laos. Strong candidates willing to work hard are encouraged to apply.",
    salary: "400 USD",
    currency: "Approx. 50,000 BDT",
    dutyHours: "10 Hours + OT",
    requirements: [
      "Original Passport",
      "4 copies of passport-size photos (White BG)",
      "Strong Physique",
      "Willing to work in Mines"
    ],
    benefits: [
      "Free Company Accommodation",
      "1-Month Work Permit Sticker Visa",
      "Flight within 30 days",
      "Complete Process in 1 Month",
      "Food: Self-catering"
    ]
  },

  // 18. Factory Worker (Laos)
  "factory-worker-laos": {
    title: "Factory / Production Worker",
    heroImage: "🏭",
    description: "JOB OPPORTUNITY: Immediate joining for factory workers in Laos. Secure your future with a stable job abroad in the production sector.",
    salary: "400 USD",
    currency: "Approx. 50,000 BDT",
    dutyHours: "10 Hours + OT",
    requirements: [
      "Original Passport",
      "4 copies of passport-size photos (White BG)",
      "Basic Dexterity",
      "Age: 18-40 Years"
    ],
    benefits: [
      "Accommodation Fully Paid by Company",
      "1-Month Work Permit Sticker Visa",
      "Departure confirmed within 30 days",
      "Very Fast Processing (1 Month)",
      "Food: Self-catering"
    ]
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
  const searchParams = useSearchParams(); 
  const countryFromUrl = searchParams.get('country'); 

  const slug = params.slug as string;
  const data = jobDetails[slug] || jobDetails["default"];

  // State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(""); 

  // Country List
  const countryList = [
    "Saudi Arabia", "Dubai (UAE)", "Qatar", "Oman", "Kuwait", "Bahrain",
    "Malaysia", "Singapore", "South Korea", "Maldives", "Brunei", "Laos",
    "Italy", "Romania", "Poland"
  ];

  // WhatsApp Numbers
  const whatsappNumbers = [
    "8801901883400", "8801901883401", "8801901883402", "8801901883403", "8801901883404",
    "8801901883405", "8801901883406", "8801901883407", "8801901883408", "8801901883409",
    "8801901883410", "8801901883411", "8801901883412", "8801901883413", "8801901883414",
    "8801901883415", "8801901883416", "8801901883417", "8801901883418", "8801901883419"
  ];

  const handleWhatsAppChat = () => {
    const randomIndex = Math.floor(Math.random() * whatsappNumbers.length);
    const selectedNumber = whatsappNumbers[randomIndex];
    const message = `Hello, I am interested in applying for the *${data.title}* position. Please guide me.`;
    window.open(`https://wa.me/${selectedNumber}?text=${encodeURIComponent(message)}`, '_blank');
  };

  /**
   * 🆕 লিড ডিস্ট্রিবিউশন লজিক (staff_list টেবিল ব্যবহার করে)
   */
  const findAvailableStaff = async () => {
    try {
      console.log("Searching for available staff from staff_list...");

      // ১. ডাটাবেস থেকে staff_list টেবিল থেকে username আনা
      const { data: staffMembers, error: staffError } = await supabase
        .from('staff_list') 
        .select('username');

      // ডিবাগিং এর জন্য লগ
      if (staffError) {
        console.error("Staff fetch error:", staffError.message); 
        return "Admin"; 
      }

      if (!staffMembers || staffMembers.length === 0) {
        console.warn("No staff members found in 'staff_list' table.");
        return "Admin";
      }

      // ২. স্টাফ লিস্ট র‍্যান্ডম করা
      const shuffledStaff = staffMembers.sort(() => 0.5 - Math.random());

      // ৩. চেক করা কার লিড ১০ এর কম
      for (const staff of shuffledStaff) {
        // এই ইউজারের বর্তমান একটিভ লিড সংখ্যা বের করা
        const { count, error } = await supabase
          .from('leads')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_to', staff.username)
          .neq('status', 'Not Interested'); 

        if (error) {
            console.error(`Error counting leads for ${staff.username}:`, error.message);
            continue;
        }

        // যদি ১০ টির কম লিড থাকে, তাকে রিটার্ন করা
        if (count !== null && count < 10) {
          return staff.username;
        }
      }

      console.log("All staff members are busy (10+ leads). Assigning to Admin.");
      return "Admin";

    } catch (error) {
      console.error("Unexpected error in assignment:", error);
      return "Admin"; 
    }
  };

  const handleFormSubmit = async (e: any) => {
    e.preventDefault();
    setFormError(""); 
    setIsSubmitting(true);

    const form = e.target;
    const mobileNumber = form.mobile.value;

    // ১. মোবাইল নম্বর ভ্যালিডেশন
    const cleanNumber = mobileNumber.replace(/\D/g, ""); 
    
    if (cleanNumber.length < 11) {
        setFormError("Mobile number must be at least 11 digits.");
        setIsSubmitting(false);
        return;
    }

    try {
      // ২. ডুপ্লিকেট চেক
      const { data: existingLead } = await supabase
        .from('leads')
        .select('id')
        .eq('mobile', mobileNumber)
        .limit(1)
        .maybeSingle();

      if (existingLead) {
        setFormError("This mobile number is already registered. A representative will contact you shortly.");
        setIsSubmitting(false);
        return;
      }

      // ৩. অটোমেটিক স্টাফ অ্যাসাইনমেন্ট
      const assignedUser = await findAvailableStaff();
      console.log("Assigned To:", assignedUser); 

      // ৪. ডাটা সাবমিট
      const leadData = {
        name: form.name.value,
        mobile: mobileNumber,
        city: form.address.value,
        country: countryFromUrl || form.country.value, 
        trade: data.title, 
        status: "New",
        source: "web",
        assigned_to: assignedUser 
      };

      const { error } = await supabase.from('leads').insert([leadData]);
      if (error) throw error;

      alert(`Application Submitted Successfully! We will contact you soon.`);
      setIsModalOpen(false);
      setFormError("");
    } catch (err: any) {
      alert("Error: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="bg-slate-50 min-h-screen relative font-sans text-slate-800">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-white pt-32 pb-20 px-6 border-b border-slate-100 relative overflow-hidden">
        {/* Decorative Blobs */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-blue-50 rounded-full blur-3xl opacity-50 -mr-20 -mt-20"></div>
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-green-50 rounded-full blur-3xl opacity-50 -ml-10 -mb-10"></div>

        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-10 relative z-10">
            <div className="flex-shrink-0">
                <div className="w-32 h-32 md:w-40 md:h-40 bg-slate-50 rounded-3xl flex items-center justify-center text-7xl shadow-lg border border-slate-100 transform rotate-3 hover:rotate-0 transition-all duration-300">
                    {data.heroImage}
                </div>
            </div>
            <div className="flex-grow text-center md:text-left">
                <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide mb-3 inline-block">
                    Job Vacancy
                </span>
                <h1 className="text-3xl md:text-5xl font-extrabold text-slate-900 mb-4 leading-tight">
                    {data.title}
                </h1>
                <p className="text-lg text-slate-500 max-w-2xl leading-relaxed">
                    {data.description}
                </p>
            </div>
            {/* Salary Card */}
            <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-6 rounded-2xl shadow-xl min-w-[250px] text-center transform hover:-translate-y-1 transition-transform">
                <p className="text-xs font-bold uppercase tracking-wider opacity-80 mb-2">Monthly Salary</p>
                <p className="text-3xl font-black mb-1">{data.salary}</p>
                <p className="text-sm font-medium opacity-90 bg-white/20 inline-block px-2 py-0.5 rounded">{data.currency}</p>
            </div>
        </div>
      </section>

      {/* Details Grid */}
      <section className="max-w-6xl mx-auto px-6 py-20">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Left: Requirements */}
            <div className="lg:col-span-2 space-y-8">
                <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
                    <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2 border-b border-slate-100 pb-4">
                        <span className="text-2xl">📋</span> Job Requirements
                    </h3>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {data.requirements.map((req: string, index: number) => (
                            <li key={index} className="flex items-start gap-3 text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100">
                                <span className="text-green-500 font-bold">✔</span>
                                <span className="text-sm font-medium">{req}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                {/* Job Description (Extra Context) */}
                <div className="bg-blue-50 p-8 rounded-2xl border border-blue-100">
                    <h3 className="text-lg font-bold text-blue-800 mb-3">Why Apply?</h3>
                    <p className="text-slate-600 leading-relaxed text-sm">
                        This is a verified job opportunity processed through <b>Al Islah International (RL-1628)</b>. 
                        We ensure legal visa processing, transparent costs, and full support until you join your workplace. 
                        Don't miss this chance to build a better future abroad.
                    </p>
                </div>
            </div>

            {/* Right: Benefits & Perks */}
            <div className="lg:col-span-1">
                <div className="bg-white p-8 rounded-2xl shadow-lg border border-slate-100 sticky top-24">
                    <h3 className="text-xl font-bold text-slate-900 mb-6 flex items-center gap-2">
                        <span className="text-2xl">🎁</span> Benefits
                    </h3>
                    
                    <div className="mb-6 pb-6 border-b border-slate-100">
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Duty Hours</p>
                        <div className="flex items-center gap-2 text-slate-700 font-bold text-lg">
                            <span className="text-xl">⏰</span> {data.dutyHours}
                        </div>
                    </div>

                    <ul className="space-y-4">
                        {data.benefits.map((ben: string, index: number) => (
                            <li key={index} className="flex items-center gap-3 text-slate-600">
                                <div className="w-8 h-8 rounded-full bg-green-50 flex items-center justify-center text-green-600 shadow-sm flex-shrink-0">
                                    ★
                                </div>
                                <span className="text-sm font-medium">{ben}</span>
                            </li>
                        ))}
                    </ul>

                    <button 
                        onClick={() => { setIsModalOpen(true); setFormError(""); }}
                        className="w-full mt-8 bg-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-blue-200 active:scale-95"
                    >
                        Apply Now
                    </button>
                </div>
            </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="bg-slate-900 text-white py-16 px-6 text-center">
        <h2 className="text-2xl md:text-3xl font-bold mb-4">Have questions about this job?</h2>
        <p className="text-slate-400 mb-8 max-w-xl mx-auto">
            Our consultants are ready to answer your queries regarding salary, visa cost, and processing time.
        </p>
        <button 
            onClick={handleWhatsAppChat}
            className="bg-green-500 text-white px-8 py-3.5 rounded-xl text-base font-bold hover:bg-green-600 transition shadow-lg flex items-center justify-center gap-2 mx-auto active:scale-95"
        >
            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
            Ask on WhatsApp
        </button>
      </section>

      {/* === MODAL FORM === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-white w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl relative animate-in zoom-in-95 duration-300">
            
            <button 
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 z-20 text-slate-400 hover:text-red-500 bg-white/50 hover:bg-red-50 rounded-full w-8 h-8 flex items-center justify-center transition"
            >
              ✕
            </button>

            {/* Header */}
            <div className="bg-blue-600 p-6 text-white text-center">
                <h2 className="text-xl font-bold">Apply for {data.title}</h2>
                <p className="text-sm opacity-90 mt-1">Start your career journey with us</p>
            </div>

            {/* Form */}
            <form onSubmit={handleFormSubmit} className="p-8 space-y-5 bg-white">
                
                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Full Name <span className="text-red-500">*</span>
                    </label>
                    <input required name="name" type="text" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium" placeholder="Your Name" />
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Mobile Number <span className="text-red-500">*</span>
                    </label>
                    <input required name="mobile" type="tel" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium font-mono" placeholder="01xxxxxxxxx" />
                </div>

                <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                        Address <span className="text-red-500">*</span>
                    </label>
                    <input required name="address" type="text" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium" placeholder="District / Thana" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                            Country <span className="text-red-500">*</span>
                        </label>
                        {countryFromUrl ? (
                          <input 
                            readOnly 
                            name="country"
                            value={countryFromUrl} 
                            className="w-full px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 font-bold outline-none cursor-not-allowed text-sm"
                          />
                        ) : (
                          <select required name="country" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 transition text-sm font-medium cursor-pointer">
                              <option value="">Select</option>
                              {countryList.map((c, i) => (
                                  <option key={i} value={c}>{c}</option>
                              ))}
                          </select>
                        )}
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">Position</label>
                        <input readOnly type="text" value={data.title} className="w-full px-4 py-3 bg-slate-100 border border-slate-200 rounded-xl text-slate-500 text-xs font-bold cursor-not-allowed truncate" />
                    </div>
                </div>

                {/* Error Message Display */}
                {formError && (
                  <div className="p-3 bg-red-50 border border-red-100 text-red-600 text-xs font-bold rounded-lg text-center animate-pulse">
                      {formError}
                  </div>
                )}

                {/* Submit Actions */}
                <div className="flex gap-3 pt-4">
                    <button 
                        type="button"
                        onClick={() => setIsModalOpen(false)}
                        className="flex-1 bg-slate-100 text-slate-600 py-3.5 rounded-xl font-bold hover:bg-slate-200 transition text-sm"
                    >
                        Cancel
                    </button>
                    <button 
                        type="submit"
                        disabled={isSubmitting}
                        className="flex-1 bg-blue-600 text-white py-3.5 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isSubmitting ? "Processing..." : "Submit Request"}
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