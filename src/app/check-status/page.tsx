"use client";

import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export default function CheckStatusPage() {
  const [passportNo, setPassportNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // --- 4 Sections Data State ---
  const [results, setResults] = useState({
    passport: null as any,  // Visa Processing
    interview: null as any, // Interview Schedule
    afterKsa: null as any,  // After KSA
    return: null as any     // Passport Return
  });

  const [staffInfo, setStaffInfo] = useState<any>(null);

  // === Search Logic ===
  const handleCheckStatus = async (e: any) => {
    e.preventDefault();
    setError("");
    setResults({ passport: null, interview: null, afterKsa: null, return: null });
    setStaffInfo(null);
    setLoading(true);

    const cleanPassport = passportNo.trim();

    try {
      const [passportRes, interviewRes, ksaRes, returnRes] = await Promise.all([
        supabase.from('passport_list').select('*').ilike('passport_no', cleanPassport).maybeSingle(),
        supabase.from('interview_list').select('*').ilike('passport', cleanPassport).maybeSingle(),
        supabase.from('after_ksa_list').select('*').ilike('passport_no', cleanPassport).maybeSingle(),
        supabase.from('passport_return_list').select('*').ilike('passport_no', cleanPassport).maybeSingle()
      ]);

      const newResults = {
        passport: passportRes.data,
        interview: interviewRes.data,
        afterKsa: ksaRes.data,
        return: returnRes.data
      };

      setResults(newResults);

      if (newResults.interview && newResults.interview.staff_ref) {
        const { data: staffData } = await supabase
          .from('staff_list')
          .select('name, phone')
          .ilike('name', newResults.interview.staff_ref.trim())
          .maybeSingle();
        if (staffData) setStaffInfo(staffData);
      }

      if (!newResults.passport && !newResults.interview && !newResults.afterKsa && !newResults.return) {
        setError("No record found in our database with this Passport Number.");
      }

    } catch (err: any) {
      console.error("Error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // === PDF Generator ===
  const downloadEntryPass = () => {
    const result = results.interview;
    if (!result) return;
    
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const toUpper = (str: any) => (str ? String(str).toUpperCase() : "");

    // Header
    const imgBn = new Image(); const imgEn = new Image();
    imgBn.src = "/images/bn.png"; imgEn.src = "/images/en.png";
    try { doc.addImage(imgBn, "PNG", 15, 10, 25, 25); doc.addImage(imgEn, "PNG", pageWidth - 40, 10, 25, 25); } catch (e) {}

    doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242); doc.setFontSize(24);
    doc.text("AL ISLAH INTERNATIONAL", pageWidth / 2, 22, { align: "center" });
    doc.setFontSize(18); doc.text("RL-1628", pageWidth / 2, 29, { align: "center" });

    doc.setTextColor(0, 0, 0); doc.setFontSize(10); doc.setFont("helvetica", "normal");
    doc.text("KA-09, KURATOLI, KHILKHET, DHAKA -1229 BANGLADESH.", pageWidth / 2, 36, { align: "center" });
    doc.text("PHONE: 09647-160160 | E-MAIL: INFO@ALISLAHINT.COM", pageWidth / 2, 41, { align: "center" });

    doc.setDrawColor(24, 119, 242); doc.setLineWidth(0.5); doc.line(15, 50, pageWidth - 15, 50);

    // Body
    doc.setFontSize(14); doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW APPOINTMENT", pageWidth / 2, 60, { align: "center" });

    const submissionId = `AI-${result.id || '000'}-${new Date().getFullYear()}`;
    const refName = staffInfo ? staffInfo.name : (result.staff_ref || "");

    autoTable(doc, {
        startY: 65,
        body: [
            ["SUBMISSION ID", submissionId],
            ["CANDIDATE NAME", toUpper(result.name)],
            ["MOBILE NUMBER", toUpper(result.mobile)],
            ["PASSPORT NUMBER", toUpper(result.passport)],
            ["COUNTRY", toUpper(result.country || "SAUDI ARABIA")],
            ["JOB CATEGORY", toUpper(result.job)],
            ["APPOINTMENT DATE", toUpper(result.appointment_date)],
            ["APPOINTMENT TIME", toUpper(result.appointment_time)],
            ["STAFF REFERENCE", toUpper(refName)]
        ],
        theme: 'grid',
        styles: { fontSize: 10, cellPadding: 4, lineColor: [200, 200, 200], textColor: [50, 50, 50] },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70, fillColor: [240, 245, 255], textColor: [24, 119, 242] } },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFillColor(231, 243, 255); doc.setDrawColor(24, 119, 242);
    doc.roundedRect(15, finalY, pageWidth - 30, 25, 3, 3, "FD");

    doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.setTextColor(24, 119, 242);
    doc.text("INTERVIEW LOCATION:", 20, finalY + 8);
    doc.setFontSize(9); doc.setTextColor(0, 0, 0);
    doc.text(doc.splitTextToSize("DHAKA, KURIL BISHWA ROAD , 300 FEET ROAD, KURA TOLI, SARKER BARI AL-NOOR JAME MOSQUE NEAR OFFICE AL ISLAH INTERNATIONAL RL-1628", pageWidth - 45), 20, finalY + 14);

    const footerY = pageHeight - 30;
    doc.setFontSize(9); doc.setFont("helvetica", "normal");
    doc.text("NOTE: PLEASE BRING THIS ENTRY PASS ALONG WITH YOUR ORIGINAL PASSPORT.", 15, footerY);

    doc.save(`APPOINTMENT_${toUpper(result.passport)}.pdf`);
  };

  // Status Style Helper
  const getStatusStyle = (status: string) => {
    if (!status || status === "Pending") return { color: "bg-gray-100", border: "border-gray-200", icon: "🕒", text: "text-gray-500", bg: "bg-gray-50" };
    const s = status.toUpperCase();
    if (["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "PASSED", "SELECTED", "FLIGHT CONFIRMED", "RECEIVED"].includes(s)) {
      return { color: "bg-[#42b72a]", border: "border-green-200", icon: "✅", text: "text-[#42b72a]", bg: "bg-green-50" };
    }
    if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE", "REJECTED", "RETURNED", "CANCELLED"].includes(s)) {
      return { color: "bg-red-500", border: "border-red-200", icon: "❌", text: "text-red-600", bg: "bg-red-50" };
    }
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
          
          {/* Header */}
          <div className="bg-[#1877F2] rounded-t-2xl p-8 md:p-10 text-center text-white shadow-lg relative overflow-hidden">
             <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full -mr-20 -mt-20"></div>
             <div className="absolute bottom-0 left-0 w-40 h-40 bg-black opacity-5 rounded-full -ml-10 -mb-10"></div>
             <h1 className="text-3xl md:text-4xl font-bold mb-2 tracking-tight">Track Application</h1>
             <p className="text-blue-100 font-medium opacity-90">Search Visa Processing, Interview & Return Status</p>
          </div>

          {/* Search Box */}
          <div className="bg-white p-8 md:p-10 rounded-b-2xl shadow-xl border border-t-0 border-gray-100 -mt-1 z-10 relative">
            <form onSubmit={handleCheckStatus} className="flex flex-col md:flex-row gap-4 max-w-2xl mx-auto">
              <input 
                type="text" required placeholder="Enter Passport Number..." 
                className="w-full pl-6 pr-4 py-4 bg-gray-50 border border-gray-200 rounded-xl focus:border-[#1877F2] focus:ring-2 focus:ring-blue-100 outline-none font-bold uppercase text-gray-700 transition-all" 
                value={passportNo} onChange={(e) => setPassportNo(e.target.value)} 
              />
              <button disabled={loading} type="submit" className="bg-[#1877F2] text-white px-8 py-4 rounded-xl font-bold hover:bg-[#166fe5] shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition-all active:scale-95 disabled:bg-gray-400">
                {loading ? "..." : "🔍 Search"}
              </button>
            </form>
            {error && <div className="mt-6 text-red-600 font-bold text-center bg-red-50 py-3 rounded-lg animate-pulse">{error}</div>}
          </div>

          <div className="space-y-8 mt-8">

            {/* --- 1. VISA PROCESSING (Passport List) --- */}
            {results.passport && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                 <div className="flex items-center gap-2 mb-3 px-2">
                    <span className="bg-teal-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Visa Processing</span>
                </div>

                <div className="bg-white p-6 md:p-8 rounded-2xl shadow-lg border border-gray-100">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-gray-100 pb-6 gap-4">
                        <div>
                            <h2 className="text-2xl font-black text-gray-800 uppercase">{results.passport.name}</h2>
                            <p className="text-sm font-bold text-gray-400 font-mono">PP: {results.passport.passport_no}</p>
                        </div>
                        {/* UPDATE: Static Visa Office Info */}
                        <div className="text-left md:text-right">
                             <span className="block text-xs font-bold text-gray-400 uppercase">VISA OFFICE</span>
                             <span className="font-bold text-[#1877F2] text-sm uppercase">AL ISLAH INTERNATIONAL RL-1628</span>
                        </div>
                    </div>

                    {/* ENTRY DATE (from date), PAID, DUE */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                        <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 text-center">
                            <p className="text-xs font-bold text-blue-500 uppercase">Entry Date</p>
                            <p className="text-lg font-bold text-gray-800">{results.passport.date || "N/A"}</p>
                        </div>
                        <div className="bg-green-50 p-4 rounded-xl border border-green-100 text-center">
                            <p className="text-xs font-bold text-green-600 uppercase">Total Paid</p>
                            <p className="text-xl font-black text-green-700">৳ {Number(results.passport.paid || 0).toLocaleString()}</p>
                        </div>
                        <div className="bg-red-50 p-4 rounded-xl border border-red-100 text-center">
                            <p className="text-xs font-bold text-red-500 uppercase">Total Due</p>
                            <p className="text-xl font-black text-red-600">৳ {Number(results.passport.due || 0).toLocaleString()}</p>
                        </div>
                    </div>

                    <h3 className="text-sm font-bold text-gray-400 uppercase mb-4 tracking-widest">Workflow Progress</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {timelineSteps.map((step, index) => {
                            const status = results.passport[step.key];
                            const style = getStatusStyle(status);
                            return (
                                <div key={index} className={`p-3 rounded-xl border ${style.border} ${style.bg} flex items-center justify-between`}>
                                    <div>
                                        <p className="text-[10px] font-bold text-gray-500 uppercase">{step.label}</p>
                                        <p className={`text-xs md:text-sm font-black uppercase ${style.text}`}>{status || "Pending"}</p>
                                    </div>
                                    <span className="text-lg">{style.icon}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
              </div>
            )}

            {/* --- 2. INTERVIEW DETAILS (Restored Previous Design) --- */}
            {results.interview && (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                <div className="flex items-center gap-2 mb-3 px-2">
                    <span className="bg-[#1877F2] text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Interview Details</span>
                </div>

                {/* MOBILE CARD VIEW */}
                <div className="md:hidden bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-200 relative">
                    <div className="bg-[#1877F2] h-24 relative flex items-center justify-center">
                         <h2 className="text-white font-bold text-lg uppercase tracking-wider">Interview Details</h2>
                    </div>
                    <div className="px-6 py-6 -mt-10 relative z-10">
                         <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 text-center mb-4">
                            <h2 className="text-xl font-black text-gray-800 uppercase">{results.interview.name}</h2>
                            <p className="text-[#1877F2] bg-[#E7F3FF] border border-blue-100 px-3 py-1 rounded-full inline-block text-xs font-bold uppercase mt-2">{results.interview.job || "Applicant"}</p>
                         </div>
                         <div className="space-y-3">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                                    <p className="text-[10px] text-gray-400 uppercase font-bold">Passport</p>
                                    <p className="font-mono font-bold text-gray-700 text-sm">{results.interview.passport}</p>
                                </div>
                                <div className="bg-gray-50 p-3 rounded-xl border border-gray-200">
                                    <p className="text-[10px] text-gray-400 uppercase font-bold">Destination</p>
                                    <p className="font-bold text-gray-700 text-sm">{results.interview.country || "Saudi Arabia"}</p>
                                </div>
                            </div>
                            <div className="bg-[#E7F3FF] p-3 rounded-xl border border-blue-100 flex justify-between items-center">
                                <div>
                                    <p className="text-[10px] text-[#1877F2] uppercase font-bold">Interview Date</p>
                                    <p className="font-bold text-[#1877F2] text-sm">{results.interview.appointment_date || "TBD"}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] text-[#1877F2] uppercase font-bold">Time</p>
                                    <p className="font-bold text-[#1877F2] text-sm">{results.interview.appointment_time || "--:--"}</p>
                                </div>
                            </div>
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

                {/* DESKTOP DASHBOARD VIEW */}
                <div className="hidden md:block bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
                    <div className="flex">
                        <div className="w-1/3 bg-[#F0F2F5] p-10 border-r border-gray-100 flex flex-col items-center justify-center text-center">
                            <div className="w-32 h-32 bg-white rounded-full p-2 shadow-sm mb-6">
                                <div className="w-full h-full bg-[#E7F3FF] rounded-full flex items-center justify-center text-5xl text-[#1877F2]">
                                    👨‍💼
                                </div>
                            </div>
                            <h2 className="text-2xl font-black text-gray-800 uppercase leading-tight mb-2">{results.interview.name}</h2>
                            <span className="bg-[#E7F3FF] text-[#1877F2] border border-blue-100 px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider mb-6">
                                {results.interview.job || "Applicant"}
                            </span>
                            <button onClick={downloadEntryPass} className="w-full bg-[#1877F2] text-white px-6 py-3 rounded-xl font-bold hover:bg-[#166fe5] transition shadow-lg shadow-blue-200 flex items-center justify-center gap-2">
                                📥 Download Pass
                            </button>
                        </div>
                        <div className="w-2/3 p-10">
                            <div className="flex items-center justify-between mb-8 pb-4 border-b border-gray-100">
                                <h3 className="text-xl font-bold text-gray-700 uppercase flex items-center gap-2">
                                    <span className="text-2xl text-[#1877F2]">📋</span> Interview Details
                                </h3>
                                <span className="text-xs font-mono text-gray-400 bg-gray-50 px-3 py-1 rounded-lg">ID: {results.interview.id || "N/A"}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-8">
                                <div>
                                    <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                        🛂 Passport Number
                                    </p>
                                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 hover:border-blue-300 transition-colors">
                                        <p className="font-mono text-xl font-bold text-gray-700 tracking-wide">{results.interview.passport}</p>
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                        🌍 Destination Country
                                    </p>
                                    <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 hover:border-blue-300 transition-colors">
                                        <p className="text-xl font-bold text-gray-700">{results.interview.country || "Saudi Arabia"}</p>
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-gray-400 uppercase mb-2 flex items-center gap-1">
                                        📅 Interview Date & Time
                                    </p>
                                    <div className="bg-[#E7F3FF] p-4 rounded-xl border border-blue-100">
                                        <p className="text-lg font-bold text-[#1877F2]">{results.interview.appointment_date || "TBD"}</p>
                                        <p className="text-sm font-bold text-blue-400 mt-1">Time: {results.interview.appointment_time || "--:--"}</p>
                                    </div>
                                </div>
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
                        </div>
                    </div>
                </div>
              </div>
            )}

            {/* --- 3. AFTER KSA --- */}
            {results.afterKsa && (
               <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                 <div className="flex items-center gap-2 mb-3 px-2">
                    <span className="bg-green-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">After KSA Status</span>
                </div>

                <div className="bg-white p-6 md:p-8 rounded-2xl shadow-lg border border-green-200 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-green-50 rounded-full -mr-10 -mt-10 opacity-50"></div>
                    <div className="relative z-10">
                        <div className="bg-green-50 p-6 rounded-2xl border border-green-100 text-center mb-6">
                            <p className="text-sm font-bold text-green-600 uppercase tracking-widest">Iqama Number</p>
                            <p className="text-3xl md:text-4xl font-black text-gray-800 mt-2">{results.afterKsa.iqama_no || "PROCESSING"}</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                                <p className="text-xs font-bold text-gray-400 uppercase">Money Back</p>
                                <p className="text-xl font-bold text-gray-800">৳ {Number(results.afterKsa.money_back || 0).toLocaleString()}</p>
                            </div>
                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                                <p className="text-xs font-bold text-gray-400 uppercase">Work By</p>
                                <p className="text-xl font-bold text-gray-800">{results.afterKsa.work_by || "N/A"}</p>
                            </div>
                        </div>
                        <div className="bg-blue-50/50 p-5 rounded-xl border border-blue-100 mb-6">
                            <p className="text-xs font-bold text-blue-400 uppercase mb-2">Work Update</p>
                            <p className="text-gray-700 font-medium leading-relaxed">{results.afterKsa.work_update || "No recent updates regarding work status."}</p>
                        </div>
                        {results.afterKsa.doc && (
                            <a href={results.afterKsa.doc} target="_blank" rel="noreferrer" className="block w-full bg-green-600 hover:bg-green-700 text-white text-center py-4 rounded-xl font-bold transition shadow-lg shadow-green-100">
                                📄 View / Download Document
                            </a>
                        )}
                    </div>
                </div>
               </div>
            )}

            {/* --- 4. PASSPORT RETURN --- */}
            {results.return && (
               <div className="animate-in fade-in slide-in-from-bottom-4 duration-900">
                 <div className="flex items-center gap-2 mb-3 px-2">
                    <span className="bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Passport Return</span>
                </div>

                <div className="bg-[#FFF5F5] p-6 md:p-8 rounded-2xl shadow-lg border border-red-100">
                    <div className="flex justify-between items-center mb-6 border-b border-red-200 pb-4">
                        <div className="flex items-center gap-3">
                            <span className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center text-xl">↩️</span>
                            <h2 className="text-lg font-black text-gray-800 uppercase">Returned Passport</h2>
                        </div>
                        <div className="bg-white border border-red-200 px-3 py-1 rounded-lg">
                            <span className="text-xs font-bold text-red-500 uppercase">SL: {results.return.id}</span>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Mofa Status</p>
                            <p className="text-lg font-bold text-gray-800 mt-1">{results.return.mofa_status || "N/A"}</p>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Mofa Fee</p>
                            <p className="text-lg font-bold text-red-600 mt-1">৳ {Number(results.return.mofa_fee || 0).toLocaleString()}</p>
                        </div>
                        <div className="bg-white p-4 rounded-xl border border-red-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Return By</p>
                            <p className="text-lg font-bold text-gray-800 mt-1">{results.return.return_by || "Office"}</p>
                        </div>
                    </div>
                    <div className="mt-6 bg-white p-4 rounded-xl border border-red-100">
                         <p className="text-xs font-bold text-gray-400 uppercase mb-1">Reason / Note</p>
                         <p className="font-medium text-gray-700">{results.return.reason} {results.return.note ? `- ${results.return.note}` : ""}</p>
                    </div>
                </div>
               </div>
            )}

          </div>

          <div className="mt-12 text-center">
            <p className="text-xs text-gray-400 font-medium">Data provided by <span className="font-bold text-gray-600">Al Islah IT Dept.</span></p>
          </div>
        </div>
      </section>
      <Footer />
    </main>
  );
}