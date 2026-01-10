"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";

export default function CareersPage() {
  
  // === বেনিফিট লিস্ট ===
  const benefits = [
    { title: "High Commission", icon: "💰", desc: "Earn up to 30k+ per file" },
    { title: "Work from Home", icon: "🏠", desc: "Complete remote freedom" },
    { title: "Flexible Hours", icon: "⏰", desc: "Work on your own time" },
    { title: "Training Provided", icon: "📚", desc: "Full visa processing training" },
    { title: "Performance Bonus", icon: "🏆", desc: "Extra rewards for targets" },
    { title: "Global Network", icon: "🌏", desc: "Connect with top employers" },
    { title: "Career Growth", icon: "🚀", desc: "Promotions for top performers" },
    { title: "Medical Support", icon: "🏥", desc: "Health benefits for staff" },
  ];

  // === ৩টি পার্টনারশিপ মডেল ===
  const careerPaths = [
    {
      title: "Branch Office Partner",
      icon: "🏢",
      description: "Open an official AL ISLAH branch in your district/thana. We provide full branding, operational support, and the highest commission structure.",
      features: ["Official Branch License", "Full Office Setup Support", "Highest Commission Rate"],
      color: "border-blue-200 bg-blue-50",
      btnColor: "bg-blue-600 hover:bg-blue-700",
      btnText: "Apply for Branch"
    },
    {
      title: "Official Agent",
      icon: "🤝",
      description: "Become our verified recruiting agent. Collect passports, manage clients in your locality, and earn handsome commissions per successful visa.",
      features: ["Official ID Card", "No Office Required", "Per File Commission"],
      color: "border-green-200 bg-green-50",
      btnColor: "bg-green-600 hover:bg-green-700",
      btnText: "Register as Agent"
    },
    {
      title: "Remote Staff",
      icon: "💻",
      description: "Work from home as a Support Executive or Digital Marketer. Help us reach more people and manage client queries online.",
      features: ["Fixed Salary + Bonus", "Work from Anywhere", "Flexible Timing"],
      color: "border-purple-200 bg-purple-50",
      btnColor: "bg-purple-600 hover:bg-purple-700",
      btnText: "Join as Staff"
    }
  ];

  return (
    <main className="bg-white min-h-screen font-sans text-gray-900">
      <Navbar />
      
      {/* === ১. হিরো সেকশন === */}
      <section className="text-center pt-24 pb-16 px-6">
        <h1 className="text-4xl md:text-6xl font-extrabold text-gray-900 mb-6 leading-tight">
          Grow Your Business with <br />
          <span className="text-blue-600">AL ISLAH INT.</span>
        </h1>
        
        <span className="bg-blue-600 text-white px-4 py-1 rounded-full text-sm font-bold uppercase tracking-wider mb-6 inline-block">
            Partner Program
        </span>

        <p className="text-gray-500 text-lg max-w-3xl mx-auto mb-16">
          Whether you want to open a **Branch Office**, become an **Official Agent**, or work as a **Remote Staff**—we have the right platform for your success.
        </p>

        {/* ইমেজ গ্রিড প্লেসহোল্ডার */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-w-6xl mx-auto opacity-80">
            <div className="h-48 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-300 font-bold border border-blue-100">Branch Setup</div>
            <div className="h-48 bg-green-50 rounded-2xl flex items-center justify-center text-green-300 font-bold border border-green-100">Agent Network</div>
            <div className="h-48 bg-purple-50 rounded-2xl flex items-center justify-center text-purple-300 font-bold border border-purple-100">Remote Work</div>
            <div className="h-48 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-300 font-bold border border-gray-100">Success</div>
        </div>
      </section>

      {/* === ২. পার্টনারশিপ মডেল (নতুন সেকশন) === */}
      <section className="py-24 px-6 bg-white">
         <div className="max-w-7xl mx-auto">
            <h2 className="text-3xl font-bold mb-12 text-center text-gray-900">Choose Your Path</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {careerPaths.map((path, index) => (
                    <div key={index} className={`rounded-3xl p-8 border hover:shadow-2xl transition duration-300 flex flex-col h-full ${path.color}`}>
                        <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-4xl shadow-sm mb-6">
                            {path.icon}
                        </div>
                        <h3 className="text-2xl font-bold text-gray-900 mb-4">{path.title}</h3>
                        <p className="text-gray-600 mb-8 leading-relaxed flex-grow">
                            {path.description}
                        </p>
                        
                        {/* Features List */}
                        <ul className="space-y-3 mb-8">
                            {path.features.map((feat, i) => (
                                <li key={i} className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                                    <span className="w-5 h-5 bg-white rounded-full flex items-center justify-center text-green-500 text-xs">✔</span>
                                    {feat}
                                </li>
                            ))}
                        </ul>

                        <Link href="/agent/register">
                            <button className={`w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg transition ${path.btnColor}`}>
                                {path.btnText}
                            </button>
                        </Link>
                    </div>
                ))}
            </div>
         </div>
      </section>

      {/* === ৩. বেনিফিট সেকশন === */}
      <section className="py-20 px-6 text-center bg-gray-50">
         <h2 className="text-3xl font-bold mb-4 text-gray-900">Why Partner with Us?</h2>
         <p className="text-gray-500 mb-16 max-w-2xl mx-auto">Exclusive benefits for our Branches, Agents, and Staff members.</p>
         
         <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-10">
            {benefits.map((benefit, index) => (
                <div key={index} className="flex flex-col items-center group">
                    <div className="text-5xl mb-4 transform group-hover:scale-110 transition duration-300">{benefit.icon}</div>
                    <h3 className="font-bold text-gray-900 mb-1">{benefit.title}</h3>
                    <p className="text-xs text-gray-500">{benefit.desc}</p>
                </div>
            ))}
         </div>
      </section>

      {/* === ৪. কালচার সেকশন (4H Culture) === */}
      <section className="py-24 px-6 bg-white border-t border-gray-100">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-16">
            
            {/* টেক্সট কন্টেন্ট */}
            <div className="w-full md:w-1/2">
                <h2 className="text-3xl font-bold text-gray-900 mb-6">Our 4H Culture</h2>
                <p className="text-gray-600 leading-relaxed text-lg mb-6">
                    Our agency culture is defined by 4H: **Honesty, Helpful, Hardworking, and Humble.** 
                </p>
                <p className="text-gray-600 leading-relaxed">
                    We believe in creating an environment where Agents and Staff can grow together. We maintain 100% transparency in our visa processing.
                </p>
            </div>

            {/* কালারফুল গ্রিড */}
            <div className="grid grid-cols-2 gap-4 w-full md:w-1/2">
                <div className="h-40 bg-red-50 rounded-xl flex items-center justify-center font-bold text-red-600 text-lg shadow-sm border border-red-100">
                    HONESTY
                </div>
                <div className="h-40 bg-blue-50 rounded-xl flex items-center justify-center font-bold text-blue-600 text-lg shadow-sm border border-blue-100">
                    HELPFUL
                </div>
                <div className="h-40 bg-yellow-50 rounded-xl flex items-center justify-center font-bold text-yellow-600 text-lg shadow-sm border border-yellow-100">
                    HARDWORKING
                </div>
                <div className="h-40 bg-green-50 rounded-xl flex items-center justify-center font-bold text-green-600 text-lg shadow-sm border border-green-100">
                    HUMBLE
                </div>
            </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}