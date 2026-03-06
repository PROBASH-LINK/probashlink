"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase"; // <-- Database import

export default function AboutPage() {
  
  // === ডাইনামিক কল এবং চ্যাট লজিক ===
  const [staffPhones, setStaffPhones] = useState<string[]>([]);

  // ১. ডাটাবেস থেকে স্টাফদের নাম্বার ফেচ করা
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

  // ২. ডাইনামিক কল হ্যান্ডলার (Random from Database)
  const handleCall = () => {
    try {
      let selectedNumber = "8801964716016"; // Default Office Number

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

  // ৩. ডাইনামিক হোয়াটসঅ্যাপ হ্যান্ডলার (Random from Database)
  const handleChat = () => {
    try {
      let selectedNumber = "8801964716016"; // Default Office Number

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

  // === স্লাইডার ডাটা ===
  const officeImages =[
    { id: 1, color: "bg-slate-100", text: "Office Reception" },
    { id: 2, color: "bg-slate-200", text: "Conference Hall" },
    { id: 3, color: "bg-slate-300", text: "Workstation Area" },
  ];
  const staffGroupImages =[
    { id: 1, color: "bg-blue-50", text: "Management Team" },
    { id: 2, color: "bg-blue-100", text: "Visa Processing Team" },
    { id: 3, color: "bg-blue-200", text: "Support Staff" },
  ];

  const [currentOfficeSlide, setCurrentOfficeSlide] = useState(0);
  const[currentStaffSlide, setCurrentStaffSlide] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setCurrentOfficeSlide((prev) => (prev === officeImages.length - 1 ? 0 : prev + 1)), 3000);
    return () => clearInterval(interval);
  },[]);

  useEffect(() => {
    const interval = setInterval(() => setCurrentStaffSlide((prev) => (prev === staffGroupImages.length - 1 ? 0 : prev + 1)), 3000);
    return () => clearInterval(interval);
  }, []);

  // === ২৪ জন স্টাফের বিস্তারিত তালিকা ===
  const teamMembers =[
    {
      id: 1,
      name: "MD WALIUR RAHMAN MIRAJ",
      role: "Managing Director",
      phone: "01901-883400",
      officePhone: "09647-160160",
      whatsapp: "8801901883400",
      imo: "01901883400",
      email: "info@alislahint.com",
      fbLink: "https://facebook.com/alislah.agency",
      image: "/images/team/miraj.jpeg"
    },
    {
      id: 2,
      name: "MD MONIRUL ISLAM LEMON",
      role: "General Manager",
      phone: "01901-883401",
      officePhone: "09647-160160",
      whatsapp: "8801901883401",
      imo: "01901883401",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/lemon.jpeg"
    },
    {
      id: 3,
      name: "MD AMJAD HOSSEN RAJU",
      role: "HR MANAGER",
      phone: "01901-883402",
      officePhone: "09647-160160",
      whatsapp: "8801901883402",
      imo: "01901883402",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/amjad.jpeg"
    },
    {
      id: 4,
      name: "MD MINHAJUL ISLAM SHAHIN",
      role: "ACCOUNT MANAGER",
      phone: "01901-883402",
      officePhone: "09647-160160",
      whatsapp: "8801901883402",
      imo: "01901883402",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/acsahin.jpeg"
    },
    {
      id: 5,
      name: "MD NAJMUL HUDA MILTON",
      role: "ASSISTANT MANAGER",
      phone: "01901-883404",
      officePhone: "09647-160160",
      whatsapp: "8801901883404",
      imo: "01901883404",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/najmul.jpeg"
    },
    {
      id: 6,
      name: "MD ARIF JUMBADAR",
      role: "ASSISTANT MANAGER",
      phone: "01901-883405",
      officePhone: "09647-160160",
      whatsapp: "8801901883405",
      imo: "01901883405",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/arif.jpeg"
    },
    {
      id: 7,
      name: "MD NAJMUL HASAN NAHID",
      role: "DELEGET DEPERTMENT",
      phone: "01901-883406",
      officePhone: "09647-160160",
      whatsapp: "8801901883406",
      imo: "01901883406",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/nahid.jpeg"
    },
    {
      id: 8,
      name: "MD ASHIK MAHAMUD",
      role: "DELEGET DEPERTMENT",
      phone: "01901-883407",
      officePhone: "09647-160160",
      whatsapp: "8801901883407",
      imo: "01901883407",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/ashik.jpeg"
    },
    {
      id: 9,
      name: "MD NAIMUL ISLAM",
      role: "DELEGET DEPERTMENT",
      phone: "01901-883408",
      officePhone: "09647-160160",
      whatsapp: "8801901883408",
      imo: "01901883408",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/naimul.jpeg"
    },
    {
      id: 10,
      name: "MD MOMIN SARKER",
      role: "MARKETING OFFICER",
      phone: "01901-883409",
      officePhone: "09647-160160",
      whatsapp: "8801901883409",
      imo: "01901883409",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/momin.jpeg"
    },
    {
      id: 11,
      name: "MD ASRAFUL ISLAM",
      role: "MARKETING OFFICER",
      phone: "01901-883410",
      officePhone: "09647-160160",
      whatsapp: "8801901883410",
      imo: "01901883410",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/asraful.jpeg"
    },
    {
      id: 12,
      name: "MD KHALID",
      role: "MARKETING OFFICER",
      phone: "01901-883411",
      officePhone: "09647-160160",
      whatsapp: "8801901883411",
      imo: "01901883411",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/khalid.jpeg"
    },
    {
      id: 13,
      name: "MD RAKIB AHMED",
      role: "MARKETING OFFICER",
      phone: "01901-883412",
      officePhone: "09647-160160",
      whatsapp: "8801901883412",
      imo: "01901883412",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/rakib.jpeg"
    },
    {
      id: 14,
      name: "MD MAMUN",
      role: "MARKETING OFFICER",
      phone: "01901-883413",
      officePhone: "09647-160160",
      whatsapp: "8801901883413",
      imo: "01901883413",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/mamun.jpeg"
    },
    {
      id: 15,
      name: "MD SAIDUR RAHMAN",
      role: "MARKETING OFFICER",
      phone: "01901-883414",
      officePhone: "09647-160160",
      whatsapp: "8801901883414",
      imo: "01901883414",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/saidur.jpeg"
    },
    {
      id: 16,
      name: "MD RIYADH ISLAM",
      role: "MARKETING OFFICER",
      phone: "01901-883415",
      officePhone: "09647-160160",
      whatsapp: "8801901883415",
      imo: "01901883415",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/riyad.jpeg"
    },
    {
      id: 17,
      name: "MD FORHAD",
      role: "MARKETING OFFICER",
      phone: "01901-883416",
      officePhone: "09647-160160",
      whatsapp: "8801901883416",
      imo: "01901883416",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/forhad.jpeg"
    },
    {
      id: 18,
      name: "MD DULAL",
      role: "MARKETING OFFICER",
      phone: "01901-883417",
      officePhone: "09647-160160",
      whatsapp: "8801901883417",
      imo: "01901883417",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/dulal.jpeg"
    },
    {
      id: 19,
      name: "MD RATAN",
      role: "MARKETING OFFICER",
      phone: "01901-883418",
      officePhone: "09647-160160",
      whatsapp: "8801901883418",
      imo: "01901883418",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/ratan.jpeg"
    },
    {
      id: 20,
      name: "MD ADOR",
      role: "MARKETING OFFICER",
      phone: "01901-883419",
      officePhone: "09647-160160",
      whatsapp: "8801901883419",
      imo: "01901883419",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/ador.jpeg"
    },
    {
      id: 21,
      name: "MD NIROB",
      role: "MARKETING OFFICER",
      phone: "01901-883420",
      officePhone: "09647-160160",
      whatsapp: "8801901883420",
      imo: "01901883420",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/nirob.jpeg"
    },
    {
      id: 22,
      name: "MD MEHEDI",
      role: "IT Assistant",
      phone: "01901-883421",
      officePhone: "09647-160160",
      whatsapp: "8801901883421",
      imo: "01901883421",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/mehedi.jpeg"
    },
    {
      id: 23,
      name: "MD JAHANGIR ALAM",
      role: "Driver",
      phone: "01901-883422",
      officePhone: "09647-160160",
      whatsapp: "8801901883422",
      imo: "01901883422",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/mjalam.jpeg"
    },
    {
      id: 24,
      name: "MD IMRAN",
      role: "Assistant",
      phone: "01901-883423",
      officePhone: "09647-160160",
      whatsapp: "8801901883423",
      imo: "01901883423",
      email: "info@alislahint.com",
      fbLink: "#",
      image: "/images/team/shahin.jpeg"
    }
  ];

  return (
    <main className="bg-slate-50 min-h-screen font-sans text-slate-800">
      <Navbar />
      
      {/* Hero Section */}
      <section className="relative text-center py-24 px-6 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full bg-white/50 pointer-events-none"></div>
        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="text-blue-600 font-bold uppercase tracking-widest text-xs mb-4 block">Recruitment Excellence</span>
            <h1 className="text-4xl md:text-6xl font-extrabold mb-6 leading-tight text-slate-900">
              About <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">AL ISLAH INT.</span>
            </h1>
            <p className="text-slate-500 text-lg md:text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
              We are a government-approved recruiting agency <span className="font-semibold text-slate-700">(RL-1628)</span> dedicated to connecting skilled manpower with top global employers across the Middle East, Asia, and Europe.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button onClick={handleCall} className="bg-blue-600 text-white px-8 py-3.5 rounded-xl font-bold text-base hover:bg-blue-700 transition shadow-lg active:scale-95 flex items-center justify-center gap-2">
                {/* Phone SVG Icon */}
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                Call Now
              </button>
              <button onClick={handleChat} className="bg-white border border-slate-200 text-slate-700 px-8 py-3.5 rounded-xl font-bold text-base hover:bg-slate-50 transition shadow-sm active:scale-95 flex items-center justify-center gap-2">
                {/* Chat SVG Icon */}
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z"/></svg>
                Chat on WhatsApp
              </button>
            </div>
        </div>
      </section>

      {/* Office Slider Section */}
      <section className="max-w-7xl mx-auto py-20 px-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            
            {/* Slider */}
            <div className="relative w-full h-80 rounded-2xl overflow-hidden shadow-2xl shadow-blue-100 border border-white">
                {officeImages.map((img, index) => (
                    <div 
                        key={img.id}
                        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${index === currentOfficeSlide ? "opacity-100" : "opacity-0"} ${img.color}`}
                    >
                        <span className="text-2xl font-bold text-slate-400 uppercase tracking-widest">{img.text}</span>
                    </div>
                ))}
            </div>

            {/* Content */}
            <div className="lg:pl-8">
                <h2 className="text-3xl font-bold mb-6 text-slate-900">Our Office & Vision</h2>
                <div className="space-y-4 text-slate-600 leading-relaxed text-base">
                    <p>
                        Located in the heart of Dhaka at <span className="font-semibold text-slate-800">Kuratoli, Khilkhet</span>, AL ISLAH INTERNATIONAL is equipped with modern facilities to ensure smooth processing for our candidates.
                    </p>
                    <p>
                        Our vision is to reduce unemployment in Bangladesh by providing legitimate and high-paying job opportunities abroad. We maintain <span className="font-semibold text-slate-800">100% transparency</span> in our visa processing.
                    </p>
                </div>
            </div>
        </div>
      </section>

      {/* Staff Slider Section */}
      <section className="py-20 px-6 bg-white border-y border-slate-100">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            
            {/* Content */}
            <div className="order-2 lg:order-1 lg:pr-8">
                <h2 className="text-3xl font-bold mb-6 text-slate-900">Meet Our Dedicated Team</h2>
                <p className="text-slate-600 leading-relaxed mb-8">
                    Our team consists of experienced visa consultants, HR professionals, and support staff who work round the clock to ensure your success.
                </p>
                <div className="bg-slate-50 p-6 rounded-xl border border-slate-100 relative">
                    <span className="absolute top-4 left-4 text-4xl text-slate-200">“</span>
                    <p className="italic text-slate-600 relative z-10 px-4">We treat every candidate's file with utmost care and responsibility. Your success is our success.</p>
                    <p className="text-right font-bold mt-4 text-sm text-blue-600 uppercase tracking-wide">- Managing Director</p>
                </div>
            </div>

            {/* Slider */}
            <div className="order-1 lg:order-2 relative w-full h-80 rounded-2xl overflow-hidden shadow-2xl shadow-blue-100 border border-white">
                {staffGroupImages.map((img, index) => (
                    <div 
                        key={img.id}
                        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${index === currentStaffSlide ? "opacity-100" : "opacity-0"} ${img.color}`}
                    >
                        <span className="text-2xl font-bold text-slate-400 uppercase tracking-widest">{img.text}</span>
                    </div>
                ))}
            </div>
        </div>
      </section>

      {/* Team Members Grid */}
      <section className="max-w-7xl mx-auto py-24 px-6">
        <div className="text-center mb-16">
            <span className="text-blue-600 font-bold uppercase tracking-widest text-xs bg-blue-50 px-3 py-1 rounded-full">Our Workforce</span>
            <h2 className="text-3xl md:text-4xl font-extrabold mt-4 text-slate-900">
              Management & Expert Staff
            </h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6 md:gap-8">
            {teamMembers.map((member, index) => (
                <div key={index} className="bg-white border border-slate-100 rounded-2xl shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 p-6 flex flex-col items-center group relative overflow-hidden">
                    
                    {/* Image */}
                    <div className="w-32 h-32 rounded-full mb-5 overflow-hidden border-4 border-slate-50 shadow-inner group-hover:border-blue-100 transition-colors">
                        <img src={member.image} alt={member.name} className="w-full h-full object-cover transform group-hover:scale-110 transition-transform duration-500" />
                    </div>
                    
                    {/* Info */}
                    <h3 className="font-bold text-lg text-slate-800 text-center mb-1">{member.name}</h3>
                    <p className="text-xs text-blue-600 font-bold uppercase tracking-wider mb-6 bg-blue-50 px-2 py-1 rounded">{member.role}</p>
                    
                    {/* Social Actions (SVG Icons) */}
                    <div className="flex justify-center gap-3 mb-6 w-full">
                        {/* WhatsApp */}
                        <a href={`https://wa.me/${member.whatsapp}`} target="_blank" className="w-10 h-10 rounded-full bg-green-50 text-green-600 flex items-center justify-center hover:bg-green-600 hover:text-white transition shadow-sm" title="WhatsApp">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/></svg>
                        </a>
                        
                        {/* Call (IMO) */}
                        <a href={`tel:${member.imo}`} className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center hover:bg-blue-600 hover:text-white transition shadow-sm" title="Call">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>
                        </a>
                        
                        {/* Facebook */}
                        <a href={member.fbLink} target="_blank" className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center hover:bg-indigo-600 hover:text-white transition shadow-sm" title="Facebook">
                            <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M18 2h-3a5 5 0 00-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 011-1h3z"/></svg>
                        </a>
                    </div>

                    {/* Contact Details */}
                    <div className="w-full space-y-2 text-xs text-slate-500">
                        <div className="flex justify-between items-center bg-slate-50 px-3 py-2 rounded-lg">
                            <span className="font-bold text-slate-400 uppercase">Mobile</span>
                            <span className="font-mono text-slate-700 font-bold">{member.phone}</span>
                        </div>
                        <div className="flex justify-between items-center bg-slate-50 px-3 py-2 rounded-lg">
                            <span className="font-bold text-slate-400 uppercase">Office</span>
                            <span className="font-mono text-slate-700 font-bold">{member.officePhone}</span>
                        </div>
                    </div>

                </div>
            ))}
        </div>
      </section>

      {/* Google Map Section */}
      <section className="py-20 bg-slate-100">
        <div className="max-w-7xl mx-auto px-6 mb-8 text-center">
            <h2 className="text-3xl font-bold text-slate-900 mb-2">Visit Our Office</h2>
            <p className="text-slate-500">AL WAFI INTERNATIONAL, Ka-9 Kuratoli Rd, Dhaka 1229</p>
        </div>
        <div className="w-full h-[500px] md:h-[600px] shadow-inner border-y border-slate-200">
            <iframe 
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3650.582336336756!2d90.41724597602324!3d23.82400938695662!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c65e7c7c3b2f%3A0x6b7b2c2c2c2c2c2c!2sKa-9%20Kuratoli%20Rd%2C%20Dhaka%201229!5e0!3m2!1sen!2sbd!4v1709123456789!5m2!1sen!2sbd" 
                width="100%" 
                height="100%" 
                style={{ border: 0 }} 
                allowFullScreen={true} 
                loading="lazy" 
                referrerPolicy="no-referrer-when-downgrade"
                className="filter grayscale hover:grayscale-0 transition duration-500"
            >
            </iframe>
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}