// ফাইল পাথ: src/app/remote/dashboard/passport-tracking/page.tsx
"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Search, Calendar, Wallet, FileText, Activity, CheckCircle, Clock, MapPin, Briefcase } from "lucide-react";

export default function RemotePassportTrackingPage() {
  const [passportNo, setPassportNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  
  const [results, setResults] = useState<{
      interview: any | null;
      passport: any | null;
  }>({ interview: null, passport: null });

  // === Timeline Workflow Steps ===
  const workflowSteps =[
    { label: "Medical Status", key: "medical_status" },
    { label: "Fit Card", key: "fit_card_status" },
    { label: "Police Clearance", key: "police_status" },
    { label: "MOFA Attestation", key: "mofa_status" },
    { label: "Visa Stamping", key: "visa_status" },
    { label: "Manpower", key: "bmet_status" },
    { label: "Flight Ticket", key: "ticket_status" },
  ];

  // === Status Helpers ===
  const isCompleted = (status: string) => {
    if (!status) return false;
    const s = status.toUpperCase();
    return ["FIT", "DONE", "YES", "UPDATED", "COMPLETE", "ISSUE", "PASSED", "SELECTED", "FLIGHT CONFIRMED", "RECEIVED"].includes(s);
  };

  const getStatusBadge = (status: string) => {
    if (!status || status === "Pending") return <span className="bg-slate-100 text-slate-500 px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit"><Clock size={10}/> Pending</span>;
    if (isCompleted(status)) return <span className="bg-green-50 text-green-600 border border-green-100 px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-fit"><CheckCircle size={10}/> {status}</span>;
    if (["UNFIT", "FAILED", "REJECTED"].includes(status.toUpperCase())) return <span className="bg-red-50 text-red-600 border border-red-100 px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-widest w-fit">❌ {status}</span>;
    return <span className="bg-blue-50 text-blue-600 border border-blue-100 px-2 py-1 rounded-md text-[10px] font-black uppercase tracking-widest w-fit">⏳ Processing</span>;
  };

  // === Search Logic ===
  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passportNo.trim()) return;

    setLoading(true);
    setError("");
    setResults({ interview: null, passport: null });

    const cleanPassport = passportNo.trim();

    try {
        const [interviewRes, passportRes] = await Promise.all([
            supabase.from('interview_list').select('*').ilike('passport', cleanPassport).maybeSingle(),
            supabase.from('passport_list').select('*').ilike('passport_no', cleanPassport).maybeSingle()
        ]);

        if (!interviewRes.data && !passportRes.data) {
            setError("No record found for this passport number.");
        } else {
            setResults({
                interview: interviewRes.data,
                passport: passportRes.data
            });
        }
    } catch (err) {
        setError("Something went wrong while searching.");
    } finally {
        setLoading(false);
    }
  };

  const hasData = results.interview || results.passport;
  const candidateName = results.interview?.name || results.passport?.name || "Unknown Candidate";
  const agentRef = results.interview?.staff_ref || results.passport?.staff || "N/A";

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans relative">
      
      {/* Header */}
      <div className="mb-8">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">LIVE STATUS</p>
          <h1 className="text-2xl md:text-3xl font-black text-slate-800">Passport Tracking</h1>
      </div>

      {/* 🔍 Search Box */}
      <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 mb-8 max-w-3xl">
          <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                  <Search className="absolute left-4 top-4 text-slate-400" size={18}/>
                  <input 
                      type="text" 
                      placeholder="Enter Passport No (e.g. A1234567)" 
                      className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl pl-11 pr-4 py-3.5 font-black text-slate-800 outline-none focus:border-blue-500 focus:bg-white transition-all uppercase placeholder:font-bold placeholder:text-slate-300"
                      value={passportNo} 
                      onChange={(e) => setPassportNo(e.target.value)} 
                  />
              </div>
              <button 
                  disabled={loading} 
                  type="submit" 
                  className="bg-blue-600 text-white px-8 py-3.5 rounded-2xl font-black hover:bg-blue-700 transition shadow-lg shadow-blue-500/20 disabled:opacity-70 flex justify-center items-center gap-2 uppercase tracking-widest text-sm"
              >
                  {loading ? <Loader2 className="animate-spin w-5 h-5" /> : "Track"}
              </button>
          </form>
          {error && <p className="mt-4 text-red-500 font-bold text-sm bg-red-50 p-3 rounded-xl border border-red-100 text-center">{error}</p>}
      </div>

      {/* 📊 RESULTS AREA */}
      {hasData && (
          <div className="space-y-6 max-w-5xl">
              
              {/* Candidate Quick Info */}
              <div className="bg-slate-900 p-6 rounded-[2rem] text-white flex flex-col md:flex-row justify-between items-start md:items-center gap-4 shadow-xl shadow-slate-900/10">
                  <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Candidate Details</p>
                      <h2 className="text-2xl font-black uppercase">{candidateName}</h2>
                      <p className="text-blue-400 font-mono font-black mt-1">🛂 {passportNo.toUpperCase()}</p>
                  </div>
                  <div className="text-left md:text-right">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Agent Reference</p>
                      <span className="bg-white/10 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest inline-block border border-white/10">💻 {agentRef}</span>
                  </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  
                  {/* === SECTOR 1: MY SCHEDULE === */}
                  <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col gap-4">
                      <h3 className="font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 text-sm border-b border-slate-50 pb-3">
                          <Calendar size={18} className="text-indigo-500"/> Schedule Info
                      </h3>
                      {results.interview ? (
                          <div className="flex flex-col gap-3">
                              <div className="grid grid-cols-2 gap-3">
                                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 flex items-center gap-1"><Briefcase size={10}/> Job Trade</p>
                                      <p className="font-black text-slate-800 text-xs uppercase">{results.interview.job}</p>
                                  </div>
                                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                                      <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1 flex items-center gap-1"><MapPin size={10}/> Destination</p>
                                      <p className="font-black text-slate-800 text-xs uppercase">{results.interview.country}</p>
                                  </div>
                              </div>
                              <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex justify-between items-center">
                                  <div>
                                      <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-0.5">Arrival Date</p>
                                      <p className="font-black text-indigo-700">{results.interview.appointment_date || "Not Set"}</p>
                                  </div>
                                  <div className="text-right">
                                      <p className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-0.5">HQ Status</p>
                                      {results.interview.result === 'Pending' ? <span className="text-[10px] font-black text-orange-600 bg-orange-100 px-2 py-1 rounded uppercase">⏳ Pending Arrival</span> : <span className="text-[10px] font-black text-green-600 bg-green-100 px-2 py-1 rounded uppercase">✅ Arrived at HQ</span>}
                                  </div>
                              </div>
                          </div>
                      ) : (
                          <p className="text-xs font-bold text-slate-400 py-4 text-center">No schedule data found.</p>
                      )}
                  </div>

                  {/* === SECTOR 2: MY COMMISSIONS === */}
                  <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col gap-4">
                      <h3 className="font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 text-sm border-b border-slate-50 pb-3">
                          <Wallet size={18} className="text-pink-500"/> Commission Status
                      </h3>
                      {results.interview ? (
                          <div className="flex flex-col items-center justify-center h-full gap-3 py-2">
                              <div className="text-center">
                                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Commission Amount</p>
                                  <h2 className="text-4xl font-black text-slate-800 tracking-tight">৳ 3,000</h2>
                              </div>
                              
                              <div className="mt-2 w-full flex justify-center">
                                  {(results.interview.result === "Pending" || results.interview.result === "Sent to HQ") && <span className="w-full text-center bg-slate-100 text-slate-500 py-3 rounded-xl text-xs font-black uppercase tracking-widest border border-slate-200">🔒 Locked (Waiting Medical)</span>}
                                  {results.interview.result === "PASSED" && <span className="w-full text-center bg-yellow-50 text-yellow-600 py-3 rounded-xl text-xs font-black uppercase tracking-widest border border-yellow-200">⏳ Unlocked & Processing</span>}
                                  {results.interview.result === "Commission Cleared" && <span className="w-full text-center bg-green-50 text-green-600 py-3 rounded-xl text-xs font-black uppercase tracking-widest border border-green-200">💸 Commission Paid</span>}
                              </div>
                          </div>
                      ) : (
                          <p className="text-xs font-bold text-slate-400 py-4 text-center">Not eligible for commission yet.</p>
                      )}
                  </div>

                  {/* === SECTOR 3: PASSPORT LIST (OFFICE RECORD) === */}
                  <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col gap-4">
                      <h3 className="font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 text-sm border-b border-slate-50 pb-3">
                          <FileText size={18} className="text-blue-500"/> Office Record
                      </h3>
                      {results.passport ? (
                          <div className="flex flex-col gap-3">
                              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex justify-between items-center">
                                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Office Entry Date</span>
                                  <span className="font-black text-slate-800 text-sm">{results.passport.date || "N/A"}</span>
                              </div>
                              
                              <div className="grid grid-cols-2 gap-3 mt-1">
                                  <div className="bg-green-50 p-4 rounded-xl border border-green-100 text-center">
                                      <p className="text-[10px] font-black text-green-600 uppercase tracking-widest mb-1">Total Paid</p>
                                      <p className="font-black text-green-700 text-lg">৳ {Number(results.passport.paid || 0).toLocaleString()}</p>
                                  </div>
                                  <div className="bg-red-50 p-4 rounded-xl border border-red-100 text-center">
                                      <p className="text-[10px] font-black text-red-500 uppercase tracking-widest mb-1">Total Due</p>
                                      <p className="font-black text-red-600 text-lg">৳ {Number(results.passport.due || 0).toLocaleString()}</p>
                                  </div>
                              </div>
                          </div>
                      ) : (
                          <p className="text-xs font-bold text-slate-400 py-8 text-center flex flex-col items-center gap-2">
                              <span>📂</span> File not entered into HQ processing yet.
                          </p>
                      )}
                  </div>

                  {/* === SECTOR 4: WORKFLOW STATUS === */}
                  <div className="bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100 flex flex-col gap-4">
                      <h3 className="font-black text-slate-800 uppercase tracking-widest flex items-center gap-2 text-sm border-b border-slate-50 pb-3">
                          <Activity size={18} className="text-orange-500"/> Processing Workflow
                      </h3>
                      {results.passport ? (
                          <div className="flex flex-col gap-2.5">
                              {workflowSteps.map((step, index) => (
                                  <div key={index} className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-100 hover:border-slate-200 transition">
                                      <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest">{step.label}</span>
                                      {getStatusBadge(results.passport[step.key])}
                                  </div>
                              ))}
                          </div>
                      ) : (
                          <p className="text-xs font-bold text-slate-400 py-8 text-center flex flex-col items-center gap-2">
                              <span>⏳</span> Waiting for medical to complete.
                          </p>
                      )}
                  </div>

              </div>
          </div>
      )}

    </div>
  );
}