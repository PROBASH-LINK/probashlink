"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function CheckStatusPage() {
  const [passportNo, setPassportNo] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // === ১. ডাটাবেস থেকে সার্চ করার লজিক ===
  const handleCheckStatus = async (e: any) => {
    e.preventDefault();
    setError("");
    setResult(null);
    setLoading(true);

    try {
      const { data, error: dbError } = await supabase
        .from('passport_list')
        .select('*')
        .eq('passport_no', passportNo.trim())
        .maybeSingle();

      if (dbError) throw dbError;

      if (!data) {
        setError("No record found. Please verify the Passport Number.");
      } else {
        setResult(data);
      }
    } catch (err: any) {
      setError("Something went wrong. Please check your connection.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // স্ট্যাটাস অনুযায়ী কালার কোড
  const getStatusStyle = (status: string) => {
    if (!status || status === "Pending") return { color: "bg-slate-200", border: "border-slate-300", icon: "🕒", text: "text-slate-500", bg: "bg-slate-50" };
    const s = status.toUpperCase();
    if (["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "PASSED"].includes(s)) {
      return { color: "bg-green-500", border: "border-green-200", icon: "✅", text: "text-green-700", bg: "bg-green-50" };
    }
    if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE", "REJECTED"].includes(s)) {
      return { color: "bg-red-500", border: "border-red-200", icon: "❌", text: "text-red-700", bg: "bg-red-50" };
    }
    return { color: "bg-blue-500", border: "border-blue-200", icon: "⏳", text: "text-blue-700", bg: "bg-blue-50" };
  };

  // টাইমলাইন ধাপসমূহ
  const timelineSteps = [
    { label: "Medical Status", key: "medical_status" },
    { label: "Police Clearance", key: "police_status" },
    { label: "Mofa Attestation", key: "mofa_status" },
    { label: "Biometric Finger", key: "tasheer_status" },
    { label: "Fit Card Status", key: "fit_card_status" },
    { label: "Visa Stamping", key: "visa_status" },
    { label: "Manpower (BMET)", key: "bmet_status" },
    { label: "Flight Ticket", key: "ticket_status" },
  ];

  return (
    <main className="min-h-screen bg-slate-50 font-sans">
      <Navbar />

      <section className="py-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">
          
          {/* Header Card */}
          <div className="bg-gradient-to-r from-blue-700 to-indigo-800 rounded-t-3xl p-8 md:p-12 text-center text-white shadow-lg relative overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-5 rounded-full -mr-20 -mt-20"></div>
            <h1 className="text-3xl md:text-4xl font-extrabold mb-2 tracking-tight">Track Your Application</h1>
            <p className="text-blue-100 font-medium">Enter your passport number to see live status</p>
          </div>

          {/* Search Form */}
          <div className="bg-white p-8 md:p-10 rounded-b-3xl shadow-xl border border-t-0 border-slate-100 -mt-2 z-10 relative">
            <form onSubmit={handleCheckStatus} className="flex flex-col md:flex-row gap-4 max-w-2xl mx-auto">
              <div className="relative flex-1">
                <span className="absolute inset-y-0 left-0 flex items-center pl-4 text-gray-400">
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                </span>
                <input 
                  type="text" 
                  required
                  placeholder="Passport Number (e.g. A1234567)" 
                  className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-50 outline-none text-lg font-bold uppercase font-mono transition"
                  value={passportNo}
                  onChange={(e) => setPassportNo(e.target.value.toUpperCase())}
                />
              </div>
              <button disabled={loading} type="submit" className="bg-blue-600 text-white px-8 py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-blue-200 active:scale-95 disabled:bg-slate-400 disabled:shadow-none flex items-center justify-center gap-2">
                {loading ? <span className="animate-spin text-xl">↻</span> : <span>🔍 Track</span>}
              </button>
            </form>
            
            {error && (
              <div className="mt-6 bg-red-50 border border-red-100 text-red-600 p-4 rounded-xl flex items-center justify-center gap-2 animate-pulse font-medium text-sm">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                {error}
              </div>
            )}
          </div>

          {/* Result Section */}
          {result && (
            <div className="mt-8 space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
              
              {/* === Client Info Card (আপডেট করা হয়েছে: Job Info যুক্ত) === */}
              <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-slate-200">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                    
                    {/* Left: Name & Passport */}
                    <div className="text-center md:text-left border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0 md:pr-4">
                        <span className="bg-blue-50 text-blue-700 text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wide mb-2 inline-block">Applicant</span>
                        <h2 className="text-xl md:text-2xl font-black text-slate-800 uppercase truncate" title={result.name}>{result.name}</h2>
                        <p className="text-slate-500 font-mono text-sm mt-1 font-bold">Pass: {result.passport_no}</p>
                    </div>

                    {/* Middle: Job / Category Information (নতুন যুক্ত করা হয়েছে) */}
                    <div className="text-center border-b md:border-b-0 md:border-r border-slate-100 pb-4 md:pb-0">
                        <div className="inline-flex items-center justify-center w-10 h-10 bg-orange-50 rounded-full mb-2 text-orange-500 text-xl">
                            💼
                        </div>
                        <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Job Profession</p>
                        <p className="text-lg font-bold text-slate-800 mt-1">{result.category || "Not Assigned"}</p>
                    </div>

                    {/* Right: Current Status */}
                    <div className="text-center md:text-right pl-0 md:pl-4">
                        <p className="text-xs font-bold text-slate-400 uppercase mb-1">Current Status</p>
                        <div className={`inline-block px-4 py-2 rounded-xl border ${result.status === 'Flight Confirmed' ? 'bg-green-50 border-green-100 text-green-700' : 'bg-blue-50 border-blue-100 text-blue-700'}`}>
                            <p className="text-base font-extrabold">{result.status}</p>
                        </div>
                    </div>

                </div>
              </div>

              {/* Finance Dashboard (Payment Info) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-slate-100 rounded-bl-full -mr-8 -mt-8 opacity-50"></div>
                    <p className="text-xs font-bold text-slate-400 uppercase mb-2">Total Agreement</p>
                    <p className="text-2xl font-black text-slate-700">{Number(result.amount).toLocaleString()} ৳</p>
                </div>
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-green-100 bg-green-50/30 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-green-100 rounded-bl-full -mr-8 -mt-8 opacity-50"></div>
                    <p className="text-xs font-bold text-green-600 uppercase mb-2">Total Paid</p>
                    <p className="text-2xl font-black text-green-600">{Number(result.paid).toLocaleString()} ৳</p>
                </div>
                <div className="bg-white p-5 rounded-2xl shadow-sm border border-red-100 bg-red-50/30 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-16 h-16 bg-red-100 rounded-bl-full -mr-8 -mt-8 opacity-50"></div>
                    <p className="text-xs font-bold text-red-600 uppercase mb-2">Due Balance</p>
                    <p className="text-2xl font-black text-red-600">{Number(result.due).toLocaleString()} ৳</p>
                </div>
              </div>

              {/* Timeline Section */}
              <div className="bg-white p-6 md:p-10 rounded-3xl shadow-lg border border-slate-100">
                <div className="flex items-center gap-3 mb-8 border-b border-slate-100 pb-4">
                    <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-xl">📅</div>
                    <h3 className="text-lg font-bold text-slate-800 uppercase tracking-wide">Processing Timeline</h3>
                </div>
                
                <div className="relative border-l-2 border-slate-200 ml-3 md:ml-6 space-y-8 pb-2">
                  {timelineSteps.map((step, index) => {
                    const status = result[step.key];
                    const style = getStatusStyle(status);
                    
                    return (
                      <div key={index} className="relative pl-8 md:pl-12 group">
                        {/* Timeline Connector Dot */}
                        <div className={`absolute -left-[9px] top-1.5 w-5 h-5 rounded-full border-4 border-white shadow-sm flex items-center justify-center z-10 ${style.color}`}></div>

                        {/* Step Card */}
                        <div className={`p-4 rounded-xl border ${style.border} ${style.bg} flex justify-between items-center transition-all hover:shadow-md`}>
                            <h4 className="font-bold text-slate-700 text-sm md:text-base">{step.label}</h4>
                            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-100 shadow-sm">
                                <span className={`text-[10px] md:text-xs font-black uppercase tracking-tight ${style.text}`}>
                                    {status || "Pending"}
                                </span>
                                <span className="text-sm">{style.icon}</span>
                            </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
              
            </div>
          )}

          {/* Helper Note */}
          <div className="mt-10 text-center">
            <p className="text-xs text-slate-400 font-medium">
                Data provided by <span className="font-bold text-slate-600">Al Islah International Database</span>.
                <br className="hidden md:block"/> If you notice any discrepancy, please contact support.
            </p>
          </div>

        </div>
      </section>

      <Footer />
    </main>
  );
}