"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";

export default function CheckStatusPage() {
  const [passportNo, setPassportNo] = useState("");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");

  const handleCheckStatus = (e: any) => {
    e.preventDefault();
    setError("");
    setResult(null);

    const interviews = JSON.parse(localStorage.getItem("interviewList") || "[]");
    const passportList = JSON.parse(localStorage.getItem("passportList") || "[]");

    const interviewData = interviews.find((item: any) => item.passport === passportNo);
    const passportData = passportList.find((item: any) => item.passportNo === passportNo);

    if (!interviewData && !passportData) {
      setError("No record found with this Passport Number. Please contact office.");
      return;
    }

    setResult({
      interview: interviewData,
      passport: passportData,
      // সব ধাপের স্ট্যাটাস আনা হচ্ছে
      workflow: passportData ? [
        { label: "Interview Status", status: interviewData?.result || "Pending" },
        { label: "Medical Status", status: passportData.medicalStatus || "Pending" },
        { label: "Police-Clearance", status: passportData.policeStatus || "Pending" },
        { label: "Mofa Attestation", status: passportData.mofaStatus || "Pending" },
        { label: "Biometric / Finger", status: passportData.tasheerStatus || "Pending" },
        { label: "Fit Card Status", status: passportData.fitCardStatus || "Pending" },
        { label: "Visa Stamping", status: passportData.visaStatus || "Pending" },
        { label: "BMET / Manpower", status: passportData.bmetStatus || "Pending" },
        { label: "Airticket", status: passportData.ticketStatus || "Pending" },
      ] : []
    });
  };

  // স্ট্যাটাস অনুযায়ী আইকন এবং কালার সেট করা
  const getStatusStyle = (status: string) => {
    const s = status.toUpperCase();
    if (["PASSED", "FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE"].includes(s)) {
      return { color: "bg-green-500", icon: "✅", text: "text-green-600" };
    }
    if (["FAILED", "UNFIT", "MISSED", "NO", "NOT UPDATE", "REJECTED"].includes(s)) {
      return { color: "bg-red-500", icon: "❌", text: "text-red-600" };
    }
    if (["PROCESSING", "SUBMITTED", "BOOKING"].includes(s)) {
      return { color: "bg-blue-500", icon: "⏳", text: "text-blue-600" };
    }
    return { color: "bg-gray-300", icon: "⚪", text: "text-gray-400" }; // Pending
  };

  return (
    <main className="bg-gray-50 min-h-screen font-sans">
      <Navbar />

      <section className="py-16 px-4 md:px-6">
        <div className="max-w-4xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
          
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-10 text-center text-white">
            <h1 className="text-3xl md:text-4xl font-extrabold mb-2 tracking-tight">Track Your Application</h1>
            <p className="opacity-90 text-sm md:text-base">Enter your Passport Number to check real-time progress</p>
          </div>

          {/* Search Form */}
          <div className="p-8 border-b border-gray-100 bg-white">
            <form onSubmit={handleCheckStatus} className="flex flex-col md:flex-row gap-4 max-w-2xl mx-auto">
              <input 
                type="text" 
                required
                placeholder="Enter Passport Number (e.g. A00123456)" 
                className="flex-1 px-5 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-100 outline-none text-lg uppercase font-mono transition"
                value={passportNo}
                onChange={(e) => setPassportNo(e.target.value.toUpperCase())}
              />
              <button type="submit" className="bg-[#0091ff] text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg transform hover:-translate-y-0.5 active:scale-95">
                Check Status
              </button>
            </form>
            {error && <p className="text-red-500 mt-6 text-center font-bold bg-red-50 p-3 rounded-lg border border-red-100">{error}</p>}
          </div>

          {/* Result Section */}
          {result && (
            <div className="p-8 md:p-12 bg-gray-50 animate-in fade-in slide-in-from-bottom-6 duration-700">
              
              {/* User Info Card */}
              <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 mb-10 flex flex-col md:flex-row justify-between items-center text-center md:text-left gap-4">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900 mb-1">{result.passport?.name || result.interview?.name}</h2>
                  <p className="text-gray-500 text-sm">Passport No: <span className="font-mono font-bold text-gray-800 bg-gray-100 px-2 py-1 rounded">{passportNo}</span></p>
                </div>
                <span className="bg-blue-100 text-blue-700 px-6 py-2 rounded-full font-bold text-sm uppercase tracking-wide shadow-sm">
                  {result.passport?.category || result.interview?.job}
                </span>
              </div>

              {/* === PROGRESS TIMELINE (9 STEPS) === */}
              <div className="max-w-2xl mx-auto">
                <h3 className="text-xl font-bold text-gray-800 mb-8 text-center border-b pb-4">Visa Processing Timeline</h3>
                
                <div className="relative border-l-4 border-gray-200 ml-4 md:ml-10 space-y-10 pb-4">
                  {result.workflow.map((step: any, index: number) => {
                    const style = getStatusStyle(step.status);
                    
                    return (
                      <div key={index} className="relative pl-8 md:pl-12 group">
                        {/* Timeline Dot (Icon) */}
                        <div className={`absolute -left-[14px] top-1 w-8 h-8 rounded-full border-4 border-white shadow-md flex items-center justify-center text-xs z-10 transition-transform group-hover:scale-110 ${style.color}`}>
                           {style.icon}
                        </div>

                        {/* Content Card */}
                        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition">
                            <h4 className="font-bold text-gray-800 text-base md:text-lg mb-1">{step.label}</h4>
                            <p className={`text-sm font-bold uppercase tracking-wider ${style.text}`}>
                                {step.status === "Pending" ? "Waiting..." : step.status}
                            </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Final Success Message (যদি সব শেষ হয়) */}
                {result.workflow[8].status === "ISSUE" && (
                    <div className="mt-10 bg-green-100 border border-green-200 p-6 rounded-xl text-center text-green-800 shadow-inner">
                        <h4 className="text-2xl font-bold mb-2">🎉 Congratulations!</h4>
                        <p>Your visa process is complete. Have a safe flight!</p>
                    </div>
                )}
              </div>
              
            </div>
          )}

          {/* Footer Note */}
          <div className="bg-gray-100 p-4 text-center text-xs text-gray-500 border-t border-gray-200">
            For more details or queries, please contact our hotline: <a href="tel:09647160160" className="text-blue-600 font-bold hover:underline">09647-160160</a>
          </div>

        </div>
      </section>

      <Footer />
    </main>
  );
}