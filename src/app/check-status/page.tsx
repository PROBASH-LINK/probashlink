"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable"; // এই লাইনটি ইম্পোর্ট করা হয়েছে

export default function CheckStatusPage() {
  const [passportNo, setPassportNo] = useState("");
  const [result, setResult] = useState<any>(null);
  const [staffInfo, setStaffInfo] = useState<any>(null);
  const [source, setSource] = useState<"passport" | "interview" | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // === ১. সার্চ লজিক ===
  const handleCheckStatus = async (e: any) => {
    e.preventDefault();
    setError("");
    setResult(null);
    setStaffInfo(null);
    setSource(null);
    setLoading(true);

    const cleanPassport = passportNo.trim();

    try {
      // --- ধাপ ১: ভিসা প্রসেসিং চেক ---
      const { data: passportData } = await supabase
        .from('passport_list')
        .select('*')
        .ilike('passport_no', cleanPassport)
        .maybeSingle();

      if (passportData) {
        setResult(passportData);
        setSource("passport");
        setLoading(false);
        return;
      }

      // --- ধাপ ২: ইন্টারভিউ লিস্ট চেক ---
      const { data: interviewData } = await supabase
        .from('interview_list')
        .select('*')
        .ilike('passport', cleanPassport)
        .maybeSingle();

      if (interviewData) {
        setResult(interviewData);
        setSource("interview");

        // --- ধাপ ৩: স্টাফ রেফারেন্স চেক ---
        if (interviewData.staff_ref) {
            const { data: staffData } = await supabase
                .from('staff_list')
                .select('name, phone')
                .ilike('name', interviewData.staff_ref.trim())
                .maybeSingle();
            
            if (staffData) {
                setStaffInfo(staffData);
            }
        }
        setLoading(false);
        return;
      }

      setError("No record found. Please check the Passport Number.");

    } catch (err: any) {
      console.error("Error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // === ২. PDF জেনারেটর (Updated to Match InterviewPage Design) ===
  const downloadEntryPass = () => {
    if (!result) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    
    // Helper to safely convert to uppercase
    const toUpper = (str: any) => (str ? String(str).toUpperCase() : "");

    // --- 1. HEADER SECTION ---
    
    // Images (Logos)
    const imgBn = new Image();
    const imgEn = new Image();
    imgBn.src = "/images/bn.png";
    imgEn.src = "/images/en.png";

    try {
        doc.addImage(imgBn, "PNG", 15, 10, 25, 25);
        doc.addImage(imgEn, "PNG", pageWidth - 40, 10, 25, 25);
    } catch (e) {
        // Fallback layout if images fail
        doc.setDrawColor(200);
        doc.rect(15, 10, 25, 25); 
        doc.rect(pageWidth - 40, 10, 25, 25);
    }

    // Company Name (Top, Big)
    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242); // Facebook Blue (#1877F2)
    doc.setFontSize(24);
    doc.text("AL ISLAH INTERNATIONAL", pageWidth / 2, 22, { align: "center" });

    // RL Number (Below, Slightly Smaller)
    doc.setFontSize(18);
    doc.text("RL-1628", pageWidth / 2, 29, { align: "center" });

    // Address & Contact (Center) - ALL UPPERCASE
    doc.setTextColor(0, 0, 0); // Black
    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text("KA-09, KURATOLI, KHILKHET, DHAKA -1229 BANGLADESH.", pageWidth / 2, 36, { align: "center" });
    doc.text("PHONE: 09647-160160 | E-MAIL: INFO@ALISLAHINT.COM", pageWidth / 2, 41, { align: "center" });
    doc.text("WEBSITE: ALISLAHINT.COM", pageWidth / 2, 46, { align: "center" });

    // Separator Line
    doc.setDrawColor(24, 119, 242);
    doc.setLineWidth(0.5);
    doc.line(15, 50, pageWidth - 15, 50);

    // --- 2. CANDIDATE DETAILS ---
    
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW APPOINTMENT", pageWidth / 2, 60, { align: "center" });

    const submissionId = `AI-${result.id || '000'}-${new Date().getFullYear()}`;
    const refName = staffInfo ? staffInfo.name : (result.staff_ref || "");

    // Table Data - ALL UPPERCASE
    const tableBody = [
        ["SUBMISSION ID", submissionId],
        ["CANDIDATE NAME", toUpper(result.name)],
        ["MOBILE NUMBER", toUpper(result.mobile)],
        ["PASSPORT NUMBER", toUpper(result.passport)],
        ["COUNTRY", toUpper(result.country || "SAUDI ARABIA")],
        ["JOB CATEGORY", toUpper(result.job)],
        ["APPOINTMENT DATE", toUpper(result.appointment_date)],
        ["APPOINTMENT TIME", toUpper(result.appointment_time)],
        ["STAFF REFERENCE", toUpper(refName)]
    ];

    autoTable(doc, {
        startY: 65,
        body: tableBody,
        theme: 'grid',
        styles: { 
            fontSize: 10, 
            cellPadding: 4, 
            lineColor: [200, 200, 200],
            textColor: [50, 50, 50]
        },
        columnStyles: { 
            0: { fontStyle: 'bold', cellWidth: 70, fillColor: [240, 245, 255], textColor: [24, 119, 242] },
            1: { textColor: [0, 0, 0], fontStyle: "bold" }
        },
    });

    // --- 3. INTERVIEW LOCATION BOX ---
    
    const finalY = (doc as any).lastAutoTable.finalY + 10;

    // Box Background
    doc.setFillColor(231, 243, 255); 
    doc.setDrawColor(24, 119, 242);  
    doc.roundedRect(15, finalY, pageWidth - 30, 25, 3, 3, "FD");

    // Location Label - ALL UPPERCASE
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW LOCATION:", 20, finalY + 8);
    
    // Updated Location Text - ALL UPPERCASE
    doc.setFontSize(9);
    doc.setFont("helvetica", "bold"); // Bold for address
    doc.setTextColor(0, 0, 0);
    const locationText = "DHAKA, KURIL BISHWA ROAD , 300 FEET ROAD, KURA TOLI, SARKER BARI AL-NOOR JAME MOSQUE NEAR OFFICE AL ISLAH INTERNATIONAL RL-1628";
    
    // Split text to fit
    const splitText = doc.splitTextToSize(locationText, pageWidth - 45);
    doc.text(splitText, 20, finalY + 14);


    // --- 4. FOOTER & INSTRUCTIONS ---

    const footerY = pageHeight - 45;

    // Authorization / Instructions Header - ALL UPPERCASE
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("IMPORTANT INSTRUCTIONS:", 15, footerY);

    // Instructions Points (Uppercase)
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("1. PLEASE BRING THIS ENTRY PASS ALONG WITH YOUR ORIGINAL PASSPORT.", 15, footerY + 6);
    doc.text("2. ARRIVE AT THE OFFICE AT LEAST 15 MINUTES BEFORE YOUR SCHEDULED TIME.", 15, footerY + 12);

    // Signature Line (Right Side)
    const sigY = pageHeight - 15;
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.5);
    doc.line(pageWidth - 70, sigY, pageWidth - 20, sigY);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(0, 0, 0);
    doc.text("AUTHORIZATION SIGNATURE", pageWidth - 45, sigY + 5, { align: "center" });

    // Save
    doc.save(`APPOINTMENT_${toUpper(result.passport)}.pdf`);
  };

  // স্ট্যাটাস কালার (Facebook Brand Style)
  const getStatusStyle = (status: string) => {
    if (!status || status === "Pending") return { color: "bg-gray-100", border: "border-gray-200", icon: "🕒", text: "text-gray-500", bg: "bg-gray-50" };
    const s = status.toUpperCase();
    
    // Success (Green)
    if (["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "PASSED", "SELECTED", "FLIGHT CONFIRMED"].includes(s)) {
      return { color: "bg-[#42b72a]", border: "border-green-200", icon: "✅", text: "text-[#42b72a]", bg: "bg-green-50" };
    }
    // Error (Red)
    if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE", "REJECTED"].includes(s)) {
      return { color: "bg-red-500", border: "border-red-200", icon: "❌", text: "text-red-600", bg: "bg-red-50" };
    }
    // Processing / Active (Facebook Blue)
    return { color: "bg-[#1877F2]", border: "border-blue-200", icon: "⏳", text: "text-[#1877F2]", bg: "bg-[#F0F8FF]" };
  };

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
    <main className="min-h-screen bg-[#F0F2F5] font-sans">
      <Navbar />

      <section className="pt-36 pb-20 px-4 md:px-6">
        <div className="max-w-4xl mx-auto">
          
          {/* Header Card - Facebook Blue Theme */}
          <div className="bg-[#1877F2] rounded-t-2xl p-8 md:p-10 text-center text-white shadow-lg relative overflow-hidden">
             <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full -mr-20 -mt-20"></div>
             <div className="absolute bottom-0 left-0 w-40 h-40 bg-black opacity-5 rounded-full -ml-10 -mb-10"></div>
             <h1 className="text-3xl md:text-4xl font-bold mb-2 tracking-tight">Track Application</h1>
             <p className="text-blue-100 font-medium opacity-90">Search Visa Processing or Interview Status</p>
          </div>

          {/* Search Form */}
          <div className="bg-white p-8 md:p-10 rounded-b-2xl shadow-xl border border-t-0 border-gray-100 -mt-1 z-10 relative">
            <form onSubmit={handleCheckStatus} className="flex flex-col md:flex-row gap-4 max-w-2xl mx-auto">
              <input 
                type="text" 
                required 
                placeholder="Enter Passport Number..." 
                className="w-full pl-6 pr-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:border-[#1877F2] focus:ring-2 focus:ring-blue-100 outline-none font-bold uppercase text-gray-700 transition-all" 
                value={passportNo} 
                onChange={(e) => setPassportNo(e.target.value)} 
              />
              <button 
                disabled={loading} 
                type="submit" 
                className="bg-[#1877F2] text-white px-8 py-4 rounded-xl font-bold hover:bg-[#166fe5] shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-gray-400"
              >
                {loading ? "..." : "🔍 Search"}
              </button>
            </form>
            {error && <div className="mt-6 text-red-600 font-bold text-center bg-red-50 py-3 rounded-lg">{error}</div>}
          </div>

          {/* === RESULT SECTION === */}
          {result && (
            <div className="mt-8 space-y-6 animate-in fade-in slide-in-from-bottom-8 duration-700">
              
              {/* --- CONDITION 1: VISA PROCESSING DATA --- */}
              {source === 'passport' && (
                <>
                  <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-gray-200">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
                        <div className="text-center md:text-left border-b md:border-b-0 md:border-r border-gray-100 pb-4 md:pb-0 md:pr-4">
                            <span className="bg-[#E7F3FF] text-[#1877F2] text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-wide mb-2 inline-block">Visa Processing</span>
                            <h2 className="text-xl md:text-2xl font-black text-gray-800 uppercase truncate" title={result.name}>{result.name}</h2>
                            <p className="text-gray-500 font-mono text-sm mt-1 font-bold">Pass: {result.passport_no}</p>
                        </div>
                        <div className="text-center border-b md:border-b-0 md:border-r border-gray-100 pb-4 md:pb-0">
                            <div className="inline-flex items-center justify-center w-10 h-10 bg-gray-100 rounded-full mb-2 text-gray-600 text-xl">💼</div>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Profession</p>
                            <p className="text-lg font-bold text-gray-800 mt-1">{result.category || "Not Assigned"}</p>
                        </div>
                        <div className="text-center md:text-right pl-0 md:pl-4">
                            <p className="text-xs font-bold text-gray-400 uppercase mb-1">Current Status</p>
                            <div className={`inline-block px-4 py-2 rounded-xl border ${result.status === 'Flight Confirmed' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-[#E7F3FF] border-blue-200 text-[#1877F2]'}`}>
                                <p className="text-base font-extrabold">{result.status}</p>
                            </div>
                        </div>
                    </div>
                  </div>

                  <div className="bg-white p-6 md:p-10 rounded-2xl shadow-lg border border-gray-100">
                    <div className="flex items-center gap-3 mb-8 border-b border-gray-100 pb-4">
                        <div className="w-10 h-10 rounded-full bg-[#E7F3FF] flex items-center justify-center text-xl text-[#1877F2]">📅</div>
                        <h3 className="text-lg font-bold text-gray-800 uppercase tracking-wide">Processing Timeline</h3>
                    </div>
                    <div className="relative border-l-2 border-gray-200 ml-3 md:ml-6 space-y-8 pb-2">
                      {timelineSteps.map((step, index) => {
                        const status = result[step.key];
                        const style = getStatusStyle(status);
                        return (
                          <div key={index} className="relative pl-8 md:pl-12 group">
                            <div className={`absolute -left-[9px] top-1.5 w-5 h-5 rounded-full border-4 border-white shadow-sm flex items-center justify-center z-10 ${status ? 'bg-[#1877F2]' : 'bg-gray-300'}`}></div>
                            <div className={`p-4 rounded-xl border ${style.border} ${style.bg} flex justify-between items-center transition-all hover:shadow-md`}>
                                <h4 className="font-bold text-gray-700 text-sm md:text-base">{step.label}</h4>
                                <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-100 shadow-sm">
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
                </>
              )}

              {/* === CONDITION 2: INTERVIEW DATA (UNIFIED COLORS) === */}
              {source === 'interview' && (
                <div className="animate-in zoom-in-95 duration-500">
                    
                    {/* === MOBILE CARD VIEW === */}
                    <div className="md:hidden bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-200 relative">
                        {/* Header Blue */}
                        <div className="bg-[#1877F2] h-24 relative flex items-center justify-center">
                             <h2 className="text-white font-bold text-lg uppercase tracking-wider">Interview Details</h2>
                        </div>
                        <div className="px-6 py-6 -mt-10 relative z-10">
                             <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 text-center mb-4">
                                <h2 className="text-xl font-black text-gray-800 uppercase">{result.name}</h2>
                                {/* Consistent Blue Badge */}
                                <p className="text-[#1877F2] bg-[#E7F3FF] border border-blue-100 px-3 py-1 rounded-full inline-block text-xs font-bold uppercase mt-2">{result.job || "Applicant"}</p>
                             </div>

                             <div className="space-y-3">
                                {/* Passport & Destination - Clean Gray */}
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                                        <p className="text-[10px] text-gray-400 uppercase font-bold">Passport</p>
                                        <p className="font-mono font-bold text-gray-700 text-sm">{result.passport}</p>
                                    </div>
                                    <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                                        <p className="text-[10px] text-gray-400 uppercase font-bold">Destination</p>
                                        <p className="font-bold text-gray-700 text-sm">{result.country || "Saudi Arabia"}</p>
                                    </div>
                                </div>

                                {/* Appointment - Blue Highlight */}
                                <div className="bg-[#E7F3FF] p-3 rounded-xl border border-blue-100 flex justify-between items-center">
                                    <div>
                                        <p className="text-[10px] text-[#1877F2] uppercase font-bold">Interview Date</p>
                                        <p className="font-bold text-[#1877F2] text-sm">{result.appointment_date || "TBD"}</p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-[10px] text-[#1877F2] uppercase font-bold">Time</p>
                                        <p className="font-bold text-[#1877F2] text-sm">{result.appointment_time || "--:--"}</p>
                                    </div>
                                </div>

                                {/* Reference Info - Neutral */}
                                {staffInfo ? (
                                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-2">
                                        <p className="text-[10px] text-gray-400 uppercase font-bold border-b border-gray-200 pb-1 mb-1">Reference Person</p>
                                        <div className="flex justify-between">
                                            <span className="text-xs text-gray-600 font-bold">Name:</span>
                                            <span className="text-xs text-gray-800 font-bold uppercase">{staffInfo.name}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="text-xs text-gray-600 font-bold">Phone:</span>
                                            <a href={`tel:${staffInfo.phone}`} className="text-xs text-[#1877F2] font-mono font-bold underline">{staffInfo.phone}</a>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="bg-gray-50 p-3 rounded-xl text-center text-xs text-gray-400 italic">No Reference Assigned</div>
                                )}
                             </div>

                             <button onClick={downloadEntryPass} className="w-full mt-6 bg-[#1877F2] text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm hover:bg-[#166fe5] transition shadow-md">
                                📥 Download Entry Pass
                             </button>
                        </div>
                    </div>

                    {/* === DESKTOP DASHBOARD VIEW (UNIFIED COLORS) === */}
                    <div className="hidden md:block bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
                        <div className="flex">
                            {/* Left Side: Identity - Light Blue Theme */}
                            <div className="w-1/3 bg-[#F0F2F5] p-10 border-r border-gray-100 flex flex-col items-center justify-center text-center">
                                <div className="w-32 h-32 bg-white rounded-full p-2 shadow-sm mb-6">
                                    <div className="w-full h-full bg-[#E7F3FF] rounded-full flex items-center justify-center text-5xl text-[#1877F2]">
                                        👨‍💼
                                    </div>
                                </div>
                                <h2 className="text-2xl font-black text-gray-800 uppercase leading-tight mb-2">{result.name}</h2>
                                {/* Job Badge */}
                                <span className="bg-[#E7F3FF] text-[#1877F2] border border-blue-100 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-6">
                                    {result.job || "Applicant"}
                                </span>
                                <button onClick={downloadEntryPass} className="w-full bg-[#1877F2] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#166fe5] transition shadow-lg shadow-blue-200 flex items-center justify-center gap-2">
                                    📥 Download Pass
                                </button>
                            </div>

                            {/* Right Side: Details (2 Columns) */}
                            <div className="w-2/3 p-10">
                                <div className="flex items-center justify-between mb-8 pb-4 border-b border-gray-100">
                                    <h3 className="text-xl font-bold text-gray-700 uppercase flex items-center gap-2">
                                        <span className="text-2xl text-[#1877F2]">📋</span> Interview Details
                                    </h3>
                                    <span className="text-xs font-mono text-gray-400 bg-gray-50 px-3 py-1 rounded-lg">ID: {result.id || "N/A"}</span>
                                </div>

                                {/* 2 COLUMN GRID START - UNIFIED DESIGN */}
                                <div className="grid grid-cols-2 gap-8">
                                    {/* 1. Passport - Clean Style */}
                                    <div>
                                        <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                            🛂 Passport Number
                                        </p>
                                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 hover:border-blue-300 transition-colors">
                                            <p className="font-mono text-xl font-bold text-gray-700 tracking-wide">{result.passport}</p>
                                        </div>
                                    </div>

                                    {/* 2. Destination - Clean Style */}
                                    <div>
                                        <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                            🌍 Destination Country
                                        </p>
                                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 hover:border-blue-300 transition-colors">
                                            <p className="text-xl font-bold text-gray-700">{result.country || "Saudi Arabia"}</p>
                                        </div>
                                    </div>

                                    {/* 3. Date & Time - Highlighted Blue */}
                                    <div>
                                        <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                            📅 Interview Date & Time
                                        </p>
                                        <div className="bg-[#E7F3FF] p-4 rounded-xl border border-blue-100">
                                            <p className="text-lg font-bold text-[#1877F2]">{result.appointment_date || "TBD"}</p>
                                            <p className="text-sm font-bold text-blue-400 mt-1">Time: {result.appointment_time || "--:--"}</p>
                                        </div>
                                    </div>

                                    {/* 4. Reference Info - Clean Style */}
                                    <div>
                                        <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                            👤 Reference Person
                                        </p>
                                        {staffInfo ? (
                                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                                                <p className="text-md font-bold text-gray-800 truncate" title={staffInfo.name}>{staffInfo.name}</p>
                                                <p className="font-mono text-sm font-bold text-gray-500 mt-1">📞 {staffInfo.phone}</p>
                                            </div>
                                        ) : (
                                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                                                <p className="text-sm italic text-gray-400">No Reference Found</p>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                {/* 2 COLUMN GRID END */}

                            </div>
                        </div>
                    </div>
                </div>
              )}
            </div>
          )}

          <div className="mt-10 text-center">
            <p className="text-xs text-gray-400 font-medium">Data provided by <span className="font-bold text-gray-600">Al Islah IT Dept.</span></p>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}