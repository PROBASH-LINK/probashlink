"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import Link from "next/link";
import { normalizePassportNumber } from "@/lib/tools/passport";

export default function SmartTrackingPage() {
  const [passportNo, setPassportNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isSpeaking, setIsSpeaking] = useState(false); // অডিও স্ট্যাটাস

  // --- 4 Sections Data State ---
  const [results, setResults] = useState({
    passport: null as any,
    interview: null as any,
    afterKsa: null as any,
    return: null as any
  });

  const [staffInfo, setStaffInfo] = useState<any>(null);

  // ভয়েস থামানোর জন্য রেফারেন্স
  const synthRef = useRef<SpeechSynthesis | null>(null);

  // পেজ থেকে বের হয়ে গেলে ভয়েস বন্ধ হবে
  useEffect(() => {
    synthRef.current = window.speechSynthesis;
    return () => {
      if (synthRef.current) {
        synthRef.current.cancel();
      }
    };
  }, []);

  // === Timeline Steps Mapping (English to Bangla for Voice) ===
  const timelineSteps = [
    { label: "Medical Status", key: "medical_status", bn: "মেডিকেল" },
    { label: "Police Clearance", key: "police_status", bn: "পুলিশ ক্লিয়ারেন্স" },
    { label: "Mofa Attestation", key: "mofa_status", bn: "মোফা" },
    { label: "Biometric Finger", key: "tasheer_status", bn: "বায়োমেট্রিক ফিঙ্গার" },
    { label: "Fit Card Status", key: "fit_card_status", bn: "ফিট কার্ড" },
    { label: "Visa Stamping", key: "visa_status", bn: "ভিসা স্ট্যাম্পিং" },
    { label: "Manpower (BMET)", key: "bmet_status", bn: "ম্যানপাওয়ার" },
    { label: "Flight Ticket", key: "ticket_status", bn: "ফ্লাইট টিকেট" },
  ];

  // === Status Helper ===
  const isCompleted = (status: string) => {
    if (!status) return false;
    const s = status.toUpperCase();
    return ["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "PASSED", "SELECTED", "FLIGHT CONFIRMED", "RECEIVED"].includes(s);
  };

  const getStatusStyle = (status: string) => {
    if (!status || status === "Pending") return { color: "bg-surface-gray-100", border: "border-line-gray-200", icon: "🕒", text: "text-ink-gray-500", bg: "bg-surface-gray-50" };
    if (isCompleted(status)) {
      return { color: "bg-[#42b72a]", border: "border-line-green-200", icon: "✅", text: "text-[#42b72a]", bg: "bg-surface-green-50" };
    }
    if (["UNFIT", "FAILED", "MISSED", "NO", "NOT UPDATE", "REJECTED", "RETURNED", "CANCELLED"].includes(status.toUpperCase())) {
      return { color: "bg-red-500", border: "border-line-red-200", icon: "❌", text: "text-ink-red-600", bg: "bg-surface-red-50" };
    }
    return { color: "bg-[#1877F2]", border: "border-line-blue-200", icon: "⏳", text: "text-ink-1877f2", bg: "bg-surface-f0f8ff" };
  };

  // === 🔊 VOICE ASSISTANT FUNCTION ===
  const speakStatus = (passportData: any) => {
    if (!passportData) return;

    // 1. নাম বের করা
    const name = passportData.name || "সম্মানিত গ্রাহক";

    // 2. সম্পন্ন এবং বাকি ধাপগুলো আলাদা করা
    let completedSteps: string[] = [];
    let pendingSteps: string[] = [];

    timelineSteps.forEach(step => {
        const status = passportData[step.key];
        if (isCompleted(status)) {
            completedSteps.push(step.bn);
        } else {
            pendingSteps.push(step.bn);
        }
    });

    // 3. স্ক্রিপ্ট তৈরি করা
    let script = `আসসালামু আলাইকুম ${name}, আল ইসলাহ ইন্টারন্যাশনালে আপনাকে স্বাগতম। `;

    if (completedSteps.length > 0) {
        script += `আপনার ${completedSteps.join(', ')} সম্পন্ন হয়েছে। `;
    } else {
        script += `এই রেকর্ডে এখনো কোনো ধাপ সম্পন্ন হওয়ার তথ্য নেই। `;
    }

    if (pendingSteps.length > 0) {
        script += `এখনো সম্পন্ন হিসেবে নথিভুক্ত নেই: ${pendingSteps.join(', ')}। `;
        script += `সম্পন্ন হওয়ার নির্ধারিত তারিখ জানতে আপনার দায়িত্বপ্রাপ্ত প্রতিনিধির সঙ্গে যোগাযোগ করুন। `;
    } else {
        script += `অভিনন্দন! আপনার সকল প্রসেস সম্পন্ন হয়েছে। `;
    }

    script += `আল ইসলাহ ইন্টারন্যাশনালের সাথে থাকার জন্য আপনাকে ধন্যবাদ।`;

    // 4. ভয়েস চালু করা
    if (synthRef.current) {
        synthRef.current.cancel(); // আগের কথা বন্ধ করা
        const utterance = new SpeechSynthesisUtterance(script);
        utterance.lang = 'bn-BD'; // বাংলা ভাষা
        utterance.rate = 0.9; // গতি স্বাভাবিক
        utterance.pitch = 1;

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);

        synthRef.current.speak(utterance);
    }
  };

  // === Main Data Fetching Function ===
  const fetchData = useCallback(async (ppNo: string) => {
    if (!ppNo) return;

    setError("");
    setResults({ passport: null, interview: null, afterKsa: null, return: null });
    setStaffInfo(null);
    setLoading(true);

    let cleanPassport: string;
    try { cleanPassport = normalizePassportNumber(ppNo); }
    catch { setError('সঠিক passport number লিখুন।'); setLoading(false); return; }

    try {
      const [passportRes, interviewRes, ksaRes, returnRes] = await Promise.all([
        supabase.from('passport_list').select('*').ilike('passport_no', cleanPassport).maybeSingle(),
        supabase.from('interview_list').select('*').ilike('passport', cleanPassport).maybeSingle(),
        supabase.from('after_ksa_list').select('*').ilike('passport_no', cleanPassport).maybeSingle(),
        supabase.from('passport_return_list').select('*').ilike('passport_no', cleanPassport).maybeSingle()
      ]);
      if ([passportRes, interviewRes, ksaRes, returnRes].some(result => result.error)) {
        throw new Error('TRACKING_UNAVAILABLE');
      }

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
        setError("No record found.");
      }

    } catch (err: any) {
      console.error("Error fetching data:", err);
      setError("তথ্য লোড করা যায়নি। আপনার লগইন সেশন যাচাই করে আবার চেষ্টা করুন।");
    } finally {
      setLoading(false);
    }
  }, []);

  // === Auto Load Data ===
  useEffect(() => {
    const storedUser = localStorage.getItem("currentUser");
    if (storedUser) {
        try {
            const userData = JSON.parse(storedUser);
            if (userData.passport_no) {
                setPassportNo(userData.passport_no);
                fetchData(userData.passport_no);
            }
        } catch (e) { console.error(e); }
    }
  }, [fetchData]);

  const handleManualSearch = (e: any) => {
    e.preventDefault();
    if(!passportNo) return;
    fetchData(passportNo);
  };

  // === PDF Generator ===
  const downloadEntryPass = () => {
    const result = results.interview;
    if (!result) return;

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const pageHeight = doc.internal.pageSize.height;
    const toUpper = (str: any) => (str ? String(str).toUpperCase() : "");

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

    doc.save(`APPOINTMENT_${toUpper(result.passport)}.pdf`);
  };

  return (
    <div className="max-w-5xl mx-auto">
      <Link href="/management/dashboard/tools" className="mb-4 inline-flex min-h-11 items-center text-sm font-semibold text-ink-blue-700">← Tools-এ ফিরুন</Link>

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-action-blue-600 to-indigo-700 rounded-3xl p-6 md:p-10 text-white shadow-xl mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-surface-white opacity-10 rounded-full -mr-10 -mt-10"></div>
        <h1 className="text-2xl md:text-3xl font-black mb-2 tracking-tight">🔍 Smart Tracking AI</h1>
        <p className="text-blue-100 text-sm opacity-90">অফিসে নথিভুক্ত অগ্রগতি দেখুন। চাইলে অডিওতে শুনুন।</p>
      </div>

      {/* Search Box */}
      <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-100 mb-8">
        <form onSubmit={handleManualSearch} className="flex flex-wrap gap-3">
          <input
            type="text"
            placeholder="Enter Passport Number..."
            aria-label="Passport number"
            maxLength={24}
            autoComplete="off"
            className="min-w-0 flex-1 bg-surface-slate-50 border border-line-slate-200 rounded-xl px-4 py-3 font-bold text-ink-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all uppercase"
            value={passportNo}
            onChange={(e) => setPassportNo(e.target.value)}
          />
          <button
            disabled={loading}
            type="submit"
            className="bg-action-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-line-blue-200 disabled:opacity-50 flex items-center gap-2"
          >
            {loading ? <span className="animate-spin text-xl">↻</span> : "Track"}
          </button>
        </form>
        {loading && <p className="mt-3 text-ink-blue-700 text-sm font-bold text-center animate-pulse">Fetching & Analyzing data...</p>}
        {error && <p className="mt-3 text-ink-red-700 font-bold text-sm text-center bg-surface-red-50 p-2 rounded-lg">{error}</p>}
      </div>

      <div className="space-y-8">

        {/* --- 1. VISA PROCESSING (Passport List) --- */}
        {results.passport && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex justify-between items-center mb-3 px-2">
                    <div className="flex items-center gap-2">
                         <span className="bg-action-teal-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Visa Processing</span>
                         {/* Audio Replay Button */}
                         <button
                            onClick={() => speakStatus(results.passport)}
                            className={`flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full border transition ${isSpeaking ? 'bg-surface-orange-100 text-ink-orange-600 border-line-orange-200 animate-pulse' : 'bg-surface-white text-ink-slate-600 border-line-slate-200 hover:bg-surface-slate-50'}`}
                         >
                            {isSpeaking ? '🔊 Speaking...' : '🔈 Replay Audio'}
                         </button>
                    </div>
                </div>

                <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-100">
                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 border-b border-line-slate-100 pb-4 gap-4">
                        <div>
                            <h2 className="text-xl font-black text-ink-slate-800 uppercase">{results.passport.name}</h2>
                            <p className="text-sm font-bold text-ink-slate-600 font-mono">PP: {results.passport.passport_no}</p>
                        </div>
                        <div className="text-left md:text-right">
                             <span className="block text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">VISA OFFICE</span>
                             <span className="font-bold text-ink-blue-700 text-xs uppercase">AL ISLAH INTERNATIONAL RL-1628</span>
                        </div>
                    </div>

                    {/* ENTRY DATE, PAID, DUE */}
                    <div className="grid grid-cols-3 gap-3 mb-6">
                        <div className="bg-surface-blue-50 p-3 rounded-xl border border-line-blue-100 text-center">
                            <p className="text-xs print:text-[10px] font-bold text-ink-blue-700 uppercase">Entry Date</p>
                            <p className="text-sm md:text-base font-bold text-ink-slate-800">{results.passport.date || "N/A"}</p>
                        </div>
                        <div className="bg-surface-green-50 p-3 rounded-xl border border-line-green-100 text-center">
                            <p className="text-xs print:text-[10px] font-bold text-ink-green-700 uppercase">Paid</p>
                            <p className="text-sm md:text-base font-black text-ink-green-700">৳ {Number(results.passport.paid || 0).toLocaleString()}</p>
                        </div>
                        <div className="bg-surface-red-50 p-3 rounded-xl border border-line-red-100 text-center">
                            <p className="text-xs print:text-[10px] font-bold text-ink-red-700 uppercase">Due</p>
                            <p className="text-sm md:text-base font-black text-ink-red-700">৳ {Number(results.passport.due || 0).toLocaleString()}</p>
                        </div>
                    </div>

                    <h3 className="text-xs font-bold text-ink-slate-600 uppercase mb-3 tracking-widest">Workflow Progress</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {timelineSteps.map((step, index) => {
                            const status = results.passport[step.key];
                            const style = getStatusStyle(status);
                            return (
                                <div key={index} className={`p-3 rounded-xl border ${style.border} ${style.bg} flex items-center justify-between`}>
                                    <div>
                                        <p className="text-xs print:text-[10px] font-bold text-ink-slate-500 uppercase">{step.label}</p>
                                        <p className={`text-xs font-black uppercase ${style.text}`}>{status || "Pending"}</p>
                                    </div>
                                    <span className="text-lg">{style.icon}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        )}

        {/* --- 2. INTERVIEW DETAILS --- */}
        {results.interview && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                <div className="flex items-center gap-2 mb-3">
                    <span className="bg-action-blue-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Interview Details</span>
                </div>

                <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-slate-100">
                    <div className="flex items-center justify-between mb-4 border-b border-line-slate-100 pb-3">
                        <h3 className="font-bold text-ink-slate-700 uppercase flex items-center gap-2">
                             Appointment Confirmed
                        </h3>
                        <span className="text-xs font-mono text-ink-slate-600 bg-surface-slate-50 px-2 py-1 rounded">ID: {results.interview.id}</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-surface-blue-50/50 p-4 rounded-xl border border-line-blue-100">
                            <p className="text-xs font-bold text-ink-blue-700 uppercase mb-1">Date & Time</p>
                            <p className="text-lg font-bold text-ink-blue-700">{results.interview.appointment_date || "TBD"}</p>
                            <p className="text-sm font-bold text-ink-blue-700">{results.interview.appointment_time || "--:--"}</p>
                        </div>
                        <div className="bg-surface-slate-50 p-4 rounded-xl border border-line-slate-200">
                            <p className="text-xs font-bold text-ink-slate-600 uppercase mb-1">Destination</p>
                            <p className="text-lg font-bold text-ink-slate-700">{results.interview.country || "Saudi Arabia"}</p>
                        </div>
                    </div>

                    <div className="mt-4 bg-surface-slate-50 p-4 rounded-xl border border-line-slate-200">
                         <p className="text-xs font-bold text-ink-slate-600 uppercase mb-1">Reference Person</p>
                         {staffInfo ? (
                             <div className="flex justify-between items-center">
                                <span className="font-bold text-ink-slate-800">{staffInfo.name}</span>
                                <a href={`tel:${staffInfo.phone}`} className="text-ink-blue-700 font-bold text-sm underline">{staffInfo.phone}</a>
                             </div>
                         ) : <span className="text-sm text-ink-slate-600 italic">No Reference</span>}
                    </div>

                    <button onClick={downloadEntryPass} className="w-full mt-6 bg-action-blue-600 text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-blue-700 transition shadow-lg shadow-line-blue-100">
                        📥 Download Entry Pass
                    </button>
                </div>
            </div>
        )}

        {/* --- 3. AFTER KSA --- */}
        {results.afterKsa && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-900">
                <div className="flex items-center gap-2 mb-3">
                    <span className="bg-action-green-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">After KSA Status</span>
                </div>
                <div className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-green-100 relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-24 h-24 bg-surface-green-50 rounded-full -mr-8 -mt-8 opacity-50"></div>

                    <div className="bg-surface-green-50 p-5 rounded-xl border border-line-green-100 text-center mb-4 relative z-10">
                        <p className="text-xs font-bold text-ink-green-700 uppercase tracking-widest">Iqama Number</p>
                        <p className="text-2xl font-black text-ink-slate-800 mt-1">{results.afterKsa.iqama_no || "PROCESSING"}</p>
                    </div>

                    <div className="bg-surface-blue-50/50 p-4 rounded-xl border border-line-blue-100 relative z-10">
                        <p className="text-xs font-bold text-ink-blue-700 uppercase mb-1">Work Update</p>
                        <p className="text-ink-slate-700 font-medium text-sm leading-relaxed">{results.afterKsa.work_update || "No recent updates."}</p>
                    </div>

                    {results.afterKsa.doc && (
                        <a href={results.afterKsa.doc} target="_blank" rel="noreferrer" className="block mt-4 w-full bg-action-green-600 hover:bg-green-700 text-white text-center py-3 rounded-xl font-bold transition shadow-md">
                            📄 View Document
                        </a>
                    )}
                </div>
            </div>
        )}

        {/* --- 4. PASSPORT RETURN --- */}
        {results.return && (
             <div className="animate-in fade-in slide-in-from-bottom-4 duration-1000">
                <div className="flex items-center gap-2 mb-3">
                    <span className="bg-action-red-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Passport Return</span>
                </div>
                <div className="bg-surface-red-50/50 p-6 rounded-2xl shadow-sm border border-line-red-100">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-full bg-surface-red-100 flex items-center justify-center text-xl">↩️</div>
                        <div>
                            <h2 className="text-base font-black text-ink-slate-800 uppercase">Returned Passport</h2>
                            <p className="text-xs text-ink-red-500 font-bold">Reason: {results.return.reason}</p>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 mb-4">
                        <div className="bg-surface-white p-3 rounded-xl border border-line-red-100">
                            <p className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Return By</p>
                            <p className="font-bold text-ink-slate-800 text-sm">{results.return.return_by || "Office"}</p>
                        </div>
                        <div className="bg-surface-white p-3 rounded-xl border border-line-red-100">
                            <p className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase">Mofa Fee</p>
                            <p className="font-bold text-ink-red-700 text-sm">৳ {Number(results.return.mofa_fee || 0).toLocaleString()}</p>
                        </div>
                    </div>
                    <div className="bg-surface-white p-3 rounded-xl border border-line-red-100">
                         <p className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase mb-1">Note</p>
                         <p className="font-medium text-ink-slate-600 text-sm">{results.return.note || "No additional notes."}</p>
                    </div>
                </div>
            </div>
        )}

      </div>
    </div>
  );
}
