"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Link from "next/link";

export default function CareersPage() {

  // === বেনিফিট লিস্ট ===
  const benefits =[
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
  const careerPaths =[
    {
      title: "Branch Office Partner",
      icon: "🏢",
      link: "/agent/register?type=branch", // ডায়নামিক লিংক
      description: "Open an official AL ISLAH branch in your district/thana. We provide full branding, operational support, and the highest commission structure.",
      features: ["Official Branch License", "Full Office Setup Support", "Highest Commission Rate"],
      color: "bg-surface-blue-50 border-line-blue-100",
      btnColor: "bg-blue-600 hover:bg-blue-700",
      btnText: "Apply for Branch",
      iconColor: "text-ink-blue-600 bg-surface-blue-100"
    },
    {
      title: "Official Agent",
      icon: "🤝",
      link: "/agent/register", // 🚀 নতুন ফিক্সড লিংক
      description: "Become our verified recruiting agent. Collect passports, manage clients in your locality, and earn handsome commissions per successful visa.",
      features:["Official ID Card", "No Office Required", "Per File Commission"],
      color: "bg-surface-green-50 border-line-green-100",
      btnColor: "bg-green-700 hover:bg-green-800",
      btnText: "Register as Agent",
      iconColor: "text-ink-green-700 bg-surface-green-100"
    },
    {
      title: "Remote Staff",
      icon: "💻",
      link: "/remote/register", // 🚀 নতুন ফিক্সড লিংক
      description: "Work from home as a Support Executive or Digital Marketer. Help us reach more people and manage client queries online.",
      features: ["Fixed Salary + Bonus", "Work from Anywhere", "Flexible Timing"],
      color: "bg-surface-purple-50 border-line-purple-100",
      btnColor: "bg-purple-600 hover:bg-purple-700",
      btnText: "Join as Staff",
      iconColor: "text-ink-purple-600 bg-surface-purple-100"
    }
  ];

  return (
    <main className="bg-surface-slate-50 min-h-screen font-sans text-ink-slate-800">
      <Navbar />

      {/* === ১. হিরো সেকশন === */}
      <section className="text-center pt-28 pb-20 px-6 relative overflow-hidden">

        {/* Background Decor */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
            <div className="absolute top-20 left-10 w-72 h-72 bg-surface-blue-100 rounded-full blur-3xl opacity-30"></div>
            <div className="absolute bottom-20 right-10 w-80 h-80 bg-surface-purple-100 rounded-full blur-3xl opacity-30"></div>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto">
            <span className="bg-surface-blue-100 text-ink-blue-700 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-6 inline-block shadow-sm">
                Partner Program
            </span>
            <h1 className="text-4xl md:text-6xl font-extrabold text-ink-slate-900 mb-6 leading-tight">
              Grow Your Business with <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">AL ISLAH INT.</span>
            </h1>
            <p className="text-ink-slate-500 text-lg md:text-xl max-w-2xl mx-auto mb-16 leading-relaxed">
              Whether you want to open a <span className="font-bold text-ink-slate-700">Branch Office</span>, become an <span className="font-bold text-ink-slate-700">Official Agent</span>, or work as a <span className="font-bold text-ink-slate-700">Remote Staff</span>—we have the right platform for your success.
            </p>

            {/* ইমেজ গ্রিড */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 opacity-90">
                <div className="h-40 bg-surface-white rounded-2xl flex items-center justify-center text-ink-blue-700 font-bold border border-line-blue-100 shadow-sm hover:shadow-md transition">Branch Setup</div>
                <div className="h-40 bg-surface-white rounded-2xl flex items-center justify-center text-ink-green-700 font-bold border border-line-green-100 shadow-sm hover:shadow-md transition">Agent Network</div>
                <div className="h-40 bg-surface-white rounded-2xl flex items-center justify-center text-ink-purple-700 font-bold border border-line-purple-100 shadow-sm hover:shadow-md transition">Remote Work</div>
                <div className="h-40 bg-surface-white rounded-2xl flex items-center justify-center text-ink-slate-500 font-bold border border-line-slate-200 shadow-sm hover:shadow-md transition">Success</div>
            </div>
        </div>
      </section>

      {/* === ২. পার্টনারশিপ মডেল === */}
      <section className="py-24 px-6 bg-surface-white border-y border-line-slate-100">
         <div className="max-w-7xl mx-auto">
            <div className="text-center mb-16">
                <h2 className="text-3xl md:text-4xl font-extrabold text-ink-slate-900">Choose Your Path</h2>
                <p className="text-ink-slate-500 mt-4">Select the partnership model that fits your goals.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {careerPaths.map((path, index) => (
                    <div key={index} className={`rounded-[2rem] p-8 border hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col h-full ${path.color}`}>
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-3xl shadow-sm mb-6 ${path.iconColor}`}>
                            {path.icon}
                        </div>
                        <h3 className="text-2xl font-bold text-ink-slate-900 mb-3">{path.title}</h3>
                        <p className="text-ink-slate-600 mb-8 leading-relaxed flex-grow text-sm">
                            {path.description}
                        </p>

                        {/* Features List */}
                        <div className="bg-surface-white/60 p-5 rounded-xl mb-8 space-y-3 backdrop-blur-sm">
                            {path.features.map((feat, i) => (
                                <div key={i} className="flex items-center gap-3 text-sm font-semibold text-ink-slate-700">
                                    <span className="w-5 h-5 bg-surface-white rounded-full flex items-center justify-center text-ink-green-700 text-xs shadow-sm border border-line-slate-100">✓</span>
                                    {feat}
                                </div>
                            ))}
                        </div>

                        {/* 🚀 আপডেটেড লিংক লজিক */}
                        <Link href={path.link}>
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
      <section className="py-24 px-6 text-center bg-surface-slate-50">
         <h2 className="text-3xl md:text-4xl font-extrabold mb-6 text-ink-slate-900">Why Partner with Us?</h2>
         <p className="text-ink-slate-500 mb-16 max-w-2xl mx-auto text-lg">Exclusive benefits tailored for our Branches, Agents, and Staff members.</p>

         <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8">
            {benefits.map((benefit, index) => (
                <div key={index} className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-100 hover:shadow-lg hover:border-line-blue-100 transition duration-300 group flex flex-col items-center">
                    <div className="text-4xl mb-4 p-4 bg-surface-slate-50 rounded-full group-hover:bg-surface-blue-50 group-hover:scale-110 transition duration-300">{benefit.icon}</div>
                    <h3 className="font-bold text-ink-slate-800 mb-2">{benefit.title}</h3>
                    <p className="text-xs text-ink-slate-500 font-medium">{benefit.desc}</p>
                </div>
            ))}
         </div>
      </section>

      {/* === ৪. কালচার সেকশন === */}
      <section className="py-24 px-6 bg-surface-white border-t border-line-slate-100">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center gap-16">

            <div className="w-full md:w-1/2 text-center md:text-left">
                <span className="text-ink-blue-700 font-bold uppercase tracking-widest text-xs mb-2 block">Our Core Values</span>
                <h2 className="text-3xl md:text-4xl font-extrabold text-ink-slate-900 mb-6">The 4H Culture</h2>
                <p className="text-ink-slate-600 leading-relaxed text-lg mb-6">
                    Our agency culture is defined by 4H: <span className="font-bold text-ink-slate-800">Honesty, Helpful, Hardworking, and Humble.</span>
                </p>
                <p className="text-ink-slate-600 leading-relaxed">
                    We believe in creating an environment where Agents and Staff can grow together. We maintain 100% transparency in our visa processing.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-4 w-full md:w-1/2">
                <div className="aspect-square bg-surface-red-50 rounded-3xl flex flex-col items-center justify-center border border-line-red-100 hover:bg-surface-red-100 transition cursor-default">
                    <span className="text-3xl mb-2">❤️</span>
                    <span className="font-bold text-ink-red-700 text-sm md:text-base tracking-widest">HONESTY</span>
                </div>
                <div className="aspect-square bg-surface-blue-50 rounded-3xl flex flex-col items-center justify-center border border-line-blue-100 hover:bg-surface-blue-100 transition cursor-default">
                    <span className="text-3xl mb-2">🤝</span>
                    <span className="font-bold text-ink-blue-700 text-sm md:text-base tracking-widest">HELPFUL</span>
                </div>
                <div className="aspect-square bg-surface-yellow-50 rounded-3xl flex flex-col items-center justify-center border border-line-yellow-100 hover:bg-surface-yellow-100 transition cursor-default">
                    <span className="text-3xl mb-2">💪</span>
                    <span className="font-bold text-ink-yellow-800 text-sm md:text-base tracking-widest">HARDWORKING</span>
                </div>
                <div className="aspect-square bg-surface-green-50 rounded-3xl flex flex-col items-center justify-center border border-line-green-100 hover:bg-surface-green-100 transition cursor-default">
                    <span className="text-3xl mb-2">🌱</span>
                    <span className="font-bold text-ink-green-700 text-sm md:text-base tracking-widest">HUMBLE</span>
                </div>
            </div>
        </div>
      </section>

      <Footer />
    </main>
  );
}
