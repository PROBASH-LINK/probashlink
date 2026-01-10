"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useState, useEffect } from "react";

export default function AboutPage() {
  
  // === কল এবং চ্যাট ফাংশন ===
  const handleCall = () => { window.location.href = `tel:+8801901883400`; };
  const handleChat = () => { window.open(`https://wa.me/8801901883400?text=Hello`, '_blank'); };

  // === স্লাইডার ডাটা ===
  const officeImages = [
    { id: 1, color: "bg-gray-100", text: "Office Reception" },
    { id: 2, color: "bg-gray-200", text: "Conference Hall" },
    { id: 3, color: "bg-gray-300", text: "Workstation Area" },
  ];
  const staffGroupImages = [
    { id: 1, color: "bg-blue-50", text: "Management Team" },
    { id: 2, color: "bg-blue-100", text: "Visa Processing Team" },
    { id: 3, color: "bg-blue-200", text: "Support Staff" },
  ];

  const [currentOfficeSlide, setCurrentOfficeSlide] = useState(0);
  const [currentStaffSlide, setCurrentStaffSlide] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => setCurrentOfficeSlide((prev) => (prev === officeImages.length - 1 ? 0 : prev + 1)), 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setCurrentStaffSlide((prev) => (prev === staffGroupImages.length - 1 ? 0 : prev + 1)), 3000);
    return () => clearInterval(interval);
  }, []);

  // === ২৪ জন স্টাফের বিস্তারিত তালিকা (এডিট করুন) ===
  const teamMembers = [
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
    <main className="bg-white min-h-screen font-sans text-gray-900">
      <Navbar />
      
      {/* Hero Section */}
      <section className="text-center py-20 px-6">
        <h1 className="text-4xl md:text-5xl font-extrabold mb-6">
          About <span className="text-blue-600">AL ISLAH INT.</span>
        </h1>
        <p className="text-gray-500 text-lg max-w-2xl mx-auto mb-10">
          We are a government-approved recruiting agency (RL-1628) dedicated to connecting skilled manpower with top global employers.
        </p>
        <div className="flex flex-col sm:flex-row justify-center gap-4">
          <button onClick={handleCall} className="bg-[#0091ff] text-white px-8 py-3 rounded-lg font-bold text-lg hover:bg-blue-600 transition shadow-lg">
            📞 Call Now
          </button>
          <button onClick={handleChat} className="bg-[#25D366] text-white px-8 py-3 rounded-lg font-bold text-lg hover:bg-[#20b858] transition shadow-lg">
            💬 Chat Now
          </button>
        </div>
      </section>

      {/* Office Slider */}
      <section className="max-w-7xl mx-auto py-16 px-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div className="relative w-full h-80 rounded-2xl overflow-hidden shadow-lg border border-gray-100">
                {officeImages.map((img, index) => (
                    <div 
                        key={img.id}
                        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${index === currentOfficeSlide ? "opacity-100" : "opacity-0"} ${img.color}`}
                    >
                        <span className="text-2xl font-bold text-gray-500">{img.text} Placeholder</span>
                    </div>
                ))}
            </div>
            <div>
                <h2 className="text-3xl font-bold mb-6">Our Office & Vision</h2>
                <p className="text-gray-600 leading-relaxed mb-4">
                    Located in the heart of Dhaka at Kuratoli, Khilkhet, AL ISLAH INTERNATIONAL is equipped with modern facilities to ensure smooth processing for our candidates.
                </p>
                <p className="text-gray-600 leading-relaxed">
                    Our vision is to reduce unemployment in Bangladesh by providing legitimate and high-paying job opportunities abroad. We maintain 100% transparency in our visa processing.
                </p>
            </div>
        </div>
      </section>

      {/* Staff Slider */}
      <section className="py-16 px-6 border-t border-gray-50">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
            <div className="order-2 md:order-1">
                <h2 className="text-3xl font-bold mb-6">Meet Our Dedicated Team</h2>
                <p className="text-gray-600 leading-relaxed mb-6">
                    Our team consists of experienced visa consultants, HR professionals, and support staff who work round the clock to ensure your success.
                </p>
                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100 shadow-sm">
                    <p className="italic text-gray-500">"We treat every candidate's file with utmost care and responsibility. Your success is our success."</p>
                    <p className="text-right font-bold mt-2">- Managing Director</p>
                </div>
            </div>
            <div className="order-1 md:order-2 relative w-full h-80 rounded-2xl overflow-hidden shadow-lg border border-gray-100">
                {staffGroupImages.map((img, index) => (
                    <div 
                        key={img.id}
                        className={`absolute inset-0 flex items-center justify-center transition-opacity duration-1000 ${index === currentStaffSlide ? "opacity-100" : "opacity-0"} ${img.color}`}
                    >
                        <span className="text-2xl font-bold text-gray-500">{img.text} Photo</span>
                    </div>
                ))}
            </div>
        </div>
      </section>

      {/* Team Members Grid */}
      <section className="max-w-7xl mx-auto py-16 px-6 border-t border-gray-50">
        <h2 className="text-3xl md:text-4xl font-bold text-center mb-16">
          Our Management & Expert Staff Team
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-8">
            {teamMembers.map((member, index) => (
                <div key={index} className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-2xl transition p-6 text-center group flex flex-col items-center relative">
                    <div className="w-40 h-40 rounded-full mb-6 overflow-hidden border-4 border-white shadow-md ring-2 ring-gray-100">
                        {/* সাধারণ img ট্যাগ ব্যবহার করা হয়েছে, লোকাল ছবির জন্য */}
                        <img src={member.image} alt={member.name} className="w-full h-full object-cover" />
                    </div>
                    
                    <h3 className="font-bold text-xl mb-1 text-gray-800">{member.name}</h3>
                    <p className="text-sm text-blue-600 font-bold mb-6 uppercase tracking-wide">{member.role}</p>
                    
                    <div className="flex justify-center gap-3 mb-6 w-full">
                        <a href={`https://wa.me/${member.whatsapp}`} target="_blank" className="bg-green-100 hover:bg-green-600 text-green-600 hover:text-white p-3 rounded-xl transition duration-300 w-12 h-12 flex items-center justify-center shadow-sm">
                            <span className="text-xl">💬</span>
                        </a>
                        <a href={`tel:${member.imo}`} className="bg-blue-100 hover:bg-blue-600 text-blue-600 hover:text-white p-3 rounded-xl transition duration-300 w-12 h-12 flex items-center justify-center shadow-sm">
                            <span className="text-xl">📞</span>
                        </a>
                        <a href={member.fbLink} target="_blank" className="bg-indigo-100 hover:bg-indigo-600 text-indigo-600 hover:text-white p-3 rounded-xl transition duration-300 w-12 h-12 flex items-center justify-center shadow-sm">
                            <span className="text-xl font-bold">f</span>
                        </a>
                    </div>

                    <div className="text-xs text-gray-500 space-y-2 w-full mb-6 text-left">
                        <div className="bg-gray-50 p-2 rounded-lg border border-gray-100 flex items-center justify-between">
                            <span className="font-bold text-gray-400">Mobile:</span>
                            <span className="font-mono text-gray-700">{member.phone}</span>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg border border-gray-100 flex items-center justify-between">
                            <span className="font-bold text-gray-400">Office:</span>
                            <span className="font-mono text-gray-700">{member.officePhone}</span>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg border border-gray-100 text-center truncate">
                            {member.email}
                        </div>
                    </div>

                </div>
            ))}
        </div>
      </section>

      {/* Google Map */}
      <section className="py-10">
        <div className="max-w-7xl mx-auto px-6 mb-6">
            <h2 className="text-2xl font-bold">Visit Our Office</h2>
            <p className="text-gray-500">AL WAFI INTERNATIONAL, Ka-9 Kuratoli Rd, Dhaka 1229</p>
        </div>
        <div className="w-full h-[600px] bg-gray-200">
            <iframe 
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3650.582336336756!2d90.41724597602324!3d23.82400938695662!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3755c65e7c7c3b2f%3A0x6b7b2c2c2c2c2c2c!2sKa-9%20Kuratoli%20Rd%2C%20Dhaka%201229!5e0!3m2!1sen!2sbd!4v1709123456789!5m2!1sen!2sbd" 
                width="100%" 
                height="100%" 
                style={{ border: 0 }} 
                allowFullScreen={true} 
                loading="lazy" 
                referrerPolicy="no-referrer-when-downgrade">
            </iframe>
        </div>
      </section>

      <CTA />
      <Footer />
    </main>
  );
}