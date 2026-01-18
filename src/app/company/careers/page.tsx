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

  // === ৩টি পার্টনারশিপ মডেল (Updated with 'type') ===
  const careerPaths = [
    {
      title: "Branch Office Partner",
      icon: "🏢",
      type: "branch", // কোয়েরি প্যারামিটার এর জন্য
      description: "Open an official AL ISLAH branch in your district/thana. We provide full branding, operational support, and the highest commission structure.",
      features: ["Official Branch License", "Full Office Setup Support", "Highest Commission Rate"],
      color: "bg-blue-50 border-blue-100",
      btnColor: "bg-blue-600 hover:bg-blue-700",
      btnText: "Apply for Branch",
      iconColor: "text-blue-600 bg-blue-100"
    },
    {
      title: "Official Agent",
      icon: "🤝",
      type: "agent", // কোয়েরি প্যারামিটার এর জন্য
      description: "Become our verified recruiting agent. Collect passports, manage clients in your locality, and earn handsome commissions per successful visa.",
      features: ["Official ID Card", "No Office Required", "Per File Commission"],
      color: "bg-green-50 border-green-100",
      btnColor: "bg-green-600 hover:bg-green-700",
      btnText: "Register as Agent",
      iconColor: "text-green-600 bg-green-100"
    },
    {
      title: "Remote Staff",
      icon: "💻",
      type: "staff", // কোয়েরি প্যারামিটার এর জন্য
      description: "Work from home as a Support Executive or Digital Marketer. Help us reach more people and manage client queries online.",
      features: ["Fixed Salary + Bonus", "Work from Anywhere", "Flexible Timing"],
      color: "bg-purple-50 border-purple-100",
      btnColor: "bg-purple-600 hover:bg-purple-700",
      btnText: "Join as Staff",
      iconColor: "text-purple-600 bg-purple-100"
    }
  ];

  return (
    <main className="bg-slate-50 min-h-screen font-sans text-slate-800">
      <Navbar />
      
      {/* === ১. হিরো সেকশন === */}
      <section className="text-center pt-28 pb-20 px-6 relative overflow-hidden">
        
        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-20 left-10 w-72 h-72 bg-blue-100 rounded-full blur-3xl opacity-30"></div>
            <div className="absolute bottom-20 right-10 w-80 h-80 bg-purple-100 rounded-full blur-3xl opacity-30"></div>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="bg-blue-100 text-blue-700 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-6 inline-block shadow-sm">
                Partner Program
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-slate-900 mb-6 leading-tight">
              Grow Your Business with <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">AL ISLAH INT.</span>
            </h1>
            <p className="text-slate-500 text-lg md:text-xl max-w-2xl mx-auto mb-16 leading-relaxed">
              Whether you want to open a <span className="font-bold text-slate-700">Branch Office</span>, become an <span className="font-bold text-slate-700">Official Agent</span>, or work as a <span className="font-bold text-slate-700">Remote Staff</span>—we have the right platform for your success.
            </p>

            {/* ইমেজ গ্রিড */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 opacity-90">
                <div className="h-40 bg-white rounded-2xl flex items-center justify-center text-blue-500 font-bold border border-blue-100 shadow-sm hover:shadow-md transition">Branch Setup</div>
                <div className="h-40 bg-white rounded-2xl flex items-center justify-center text-green-500 font-bold border border-green-100 shadow-sm hover:shadow-md transition">Agent Network</div>
                <div className="h-40 bg-white rounded-2xl flex items-center justify-center text-purple-500 font-bold border border-purple-100 shadow-sm hover:shadow-md transition">Remote Work</div>
                <div className="h-40 bg-white rounded-2xl flex items-center justify-center text-slate-500 font-bold border border-slate-200 shadow-sm hover:shadow-md transition">Success</div>
            </div>
        </div>
      </section>

      {/* === ২. পার্টনারশিপ মডেল === */}
      <section className="py-24 px-6 bg-white border-y border-slate-100">
         <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
                <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900">Choose Your Path</h2>
                <p className="text-slate-500 mt-4">Select the partnership model that fits your goals.</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {careerPaths.map((path, index) => (
                    <div key={index} className={`rounded-[2rem] p-8 border hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col h-full ${path.color}`}>
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-sm mb-6 ${path.iconColor}`}>
                            {path.icon}
                        </div>
                        <h3 className="text-2xl font-bold text-slate-900 mb-3">{path.title}</h3>
                        <p className="text-slate-600 mb-8 leading-relaxed flex-grow text-sm">
                            {path.description}
                        </p>
                        
                        {/* Features List */}
                        <div className="bg-white/60 p-5 rounded-xl mb-8 space-y-3 backdrop-blur-sm">
                            {path.features.map((feat, i) => (
                                <div key={i} className="flex items-center gap-3 text-sm font-semibold text-slate-700">
                                    <span className="w-5 h-5 bg-white rounded-full flex items-center justify-center text-green-500 text-xs shadow-sm border border-slate-100">✓</span>
                                    {feat}
                                </div>
                            ))}
                        </div>

                        {/* ডাইনামিক লিঙ্ক আপডেট */}
                        <Link href={`/agent/register?type=${path.type}`}>
                            <button className={`w-full py-4 rounded-xl text-white font-bold text-base shadow-lg hover:shadow-xl active:scale-95 transition-all flex items-center justify-center gap-2 ${path.btnColor}`}>
                                {path.btnText} <span className="text-xl">→</span>
                            </button>
                        </Link>
                    </div>
                ))}
            </div>
         </div>
      </section>

      {/* === ৩. বেনিফিট সেকশন === */}
      <section className="py-24 px-6 text-center bg-slate-50">
         <h2 className="text-3xl md:text-4xl font-extrabold mb-6 text-slate-900">Why Partner with Us?</h2>
         <p className="text-slate-500 mb-16 max-w-2xl mx-auto text-lg">Exclusive benefits tailored for our Branches, Agents, and Staff members.</p>
         
         <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
            {benefits.map((benefit, index) => (
                <div key={index} className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 hover:shadow-lg hover:border-blue-100 transition duration-300 group flex flex-col items-center">
                    <div className="text-4xl mb-4 p-4 bg-slate-50 rounded-full group-hover:bg-blue-50 group-hover:scale-110 transition duration-300">{benefit.icon}</div>
                    <h3 className="font-bold text-slate-800 mb-2">{benefit.title}</h3>
                    <p className="text-xs text-slate-500 font-medium">{benefit.desc}</p>
                </div>
            ))}
         </div>
      </section>

      {/* === ৪. কালচার সেকশন === */}
      <section className="py-24 px-6 bg-white border-t border-slate-100">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-16">
            
            <div className="w-full md:w-1/2 text-center md:text-left">
                <span className="text-blue-600 font-bold uppercase tracking-widest text-xs mb-2 block">Our Core Values</span>
                <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 mb-6">The 4H Culture</h2>
                <p className="text-slate-600 leading-relaxed text-lg mb-6">
                    Our agency culture is defined by 4H: <span className="font-bold text-slate-800">Honesty, Helpful, Hardworking, and Humble.</span> 
                </p>
                <p className="text-slate-600 leading-relaxed">
                    We believe in creating an environment where Agents and Staff can grow together. We maintain 100% transparency in our visa processing.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-4 w-full md:w-1/2">
                <div className="aspect-square bg-red-50 rounded-3xl flex flex-col items-center justify-center border border-red-100 hover:bg-red-100 transition cursor-default">
                    <span className="text-3xl mb-2">❤️</span>
                    <span className="font-bold text-red-600 text-sm md:text-base tracking-widest">HONESTY</span>
                </div>
                <div className="aspect-square bg-blue-50 rounded-3xl flex flex-col items-center justify-center border border-blue-100 hover:bg-blue-100 transition cursor-default">
                    <span className="text-3xl mb-2">🤝</span>
                    <span className="font-bold text-blue-600 text-sm md:text-base tracking-widest">HELPFUL</span>
                </div>
                <div className="aspect-square bg-yellow-50 rounded-3xl flex flex-col items-center justify-center border border-yellow-100 hover:bg-yellow-100 transition cursor-default">
                    <span className="text-3xl mb-2">💪</span>
                    <span className="font-bold text-yellow-600 text-sm md:text-base tracking-widest">HARDWORKING</span>
                </div>
                <div className="aspect-square bg-green-50 rounded-3xl flex flex-col items-center justify-center border border-green-100 hover:bg-green-100 transition cursor-default">
                    <span className="text-3xl mb-2">🌱</span>
                    <span className="font-bold text-green-600 text-sm md:text-base tracking-widest">HUMBLE</span>
                </div>
            </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}