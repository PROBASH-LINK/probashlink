"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CTA from "@/components/CTA";
import { useState, useEffect } from "react";

export default function AboutPage() {
  
  // === ১. মোবাইল নাম্বার জেনারেশন ===
  const generatePhone = (index: number) => {
    const suffix = index.toString().padStart(2, '0');
    return `019018834${suffix}`;
  };

  const contactNumbers = Array.from({ length: 24 }, (_, i) => `88${generatePhone(i)}`);

  const handleCall = () => {
    const randomNum = contactNumbers[Math.floor(Math.random() * contactNumbers.length)];
    window.location.href = `tel:+${randomNum}`;
  };

  const handleChat = () => {
    const randomNum = contactNumbers[Math.floor(Math.random() * contactNumbers.length)];
    window.open(`https://wa.me/${randomNum}?text=Hello, I want to know about your agency.`, '_blank');
  };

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
    const interval = setInterval(() => {
      setCurrentOfficeSlide((prev) => (prev === officeImages.length - 1 ? 0 : prev + 1));
    }, 3000);
    return () => clearInterval(interval);
  }, [officeImages.length]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentStaffSlide((prev) => (prev === staffGroupImages.length - 1 ? 0 : prev + 1));
    }, 3000);
    return () => clearInterval(interval);
  }, [staffGroupImages.length]);

  // === ২. টিম মেম্বার ডাটা ===
  const teamMembers = Array.from({ length: 24 }, (_, i) => {
    const name = i === 0 ? "Md. Rafiqul Islam" : i === 1 ? "Abdul Malek" : `Staff Member ${i + 1}`;
    const mobile = generatePhone(i);
    
    return {
      id: i + 1,
      name: name,
      role: i === 0 ? "Managing Director" : i === 1 ? "General Manager" : "Visa Consultant",
      phone: mobile,
      officePhone: "09647-160160",
      whatsapp: `88${mobile}`,
      imo: mobile,
      email: `staff${i+1}@alislah.com`,
      fbLink: `https://facebook.com/`,
      image: `https://ui-avatars.com/api/?name=${name}&background=random&size=256&color=fff`
    };
  });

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
          <button 
            onClick={handleCall}
            className="bg-[#0091ff] text-white px-8 py-3 rounded-lg font-bold text-lg hover:bg-blue-600 transition shadow-lg"
          >
            📞 Call Now
          </button>
          <button 
            onClick={handleChat}
            className="bg-[#25D366] text-white px-8 py-3 rounded-lg font-bold text-lg hover:bg-[#20b858] transition shadow-lg"
          >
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

      {/* Team Members */}
      <section className="max-w-7xl mx-auto py-16 px-6 border-t border-gray-50">
        <h2 className="text-3xl md:text-4xl font-bold text-center mb-16">
          Our Management & Expert Staff Team
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-8">
            {teamMembers.map((member, index) => (
                <div key={index} className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-2xl transition p-6 text-center group flex flex-col items-center relative">
                    <div className="w-40 h-40 rounded-full mb-6 overflow-hidden border-4 border-white shadow-md ring-2 ring-gray-100">
                        <img 
                            src={member.image} 
                            alt={member.name}
                            className="w-full h-full object-cover"
                        />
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

                    <button className="w-full border-2 border-blue-500 text-blue-600 text-xs font-bold py-3 rounded-lg hover:bg-blue-600 hover:text-white transition uppercase tracking-wider">
                        Download Card
                    </button>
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