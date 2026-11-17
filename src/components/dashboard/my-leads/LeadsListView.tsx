"use client";

import { useState, useEffect } from "react";
import type {LeadListRecord,LeadUser,EscalatedLead} from './lead-types';
import ApplyLeadDetails from "./ApplyLeadDetails";
import toast from "react-hot-toast";
import {
  PhoneCall, MessageSquare, Eye, EyeOff, History, AlertTriangle,
  Clock, Loader2, Copy, CheckCheck
} from "lucide-react";

interface LeadsListViewProps {
  leads: LeadListRecord[];
  loading: boolean;
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  limit: number;
  totalCount: number;
  currentUser: LeadUser | null;
  revealedPhones: Record<number, boolean>;
  togglePhoneReveal: (id: number) => void;
  triggerAutoReassignSLA: () => void;
  isReassigningSLA: boolean;
  onOpenCall: (lead: LeadListRecord) => void;
  onOpenHistory: (lead: LeadListRecord) => void;
  onStatusChange: (id: number, status: string) => void;
  escalatedLeads: EscalatedLead[];
  staffList: {name:string;username:string}[];
  onAssignMissedLead: (lead: EscalatedLead, staffUsername: string) => void;
}

export default function LeadsListView({
  leads,
  loading,
  page,
  setPage,
  limit,
  totalCount,
  currentUser,
  revealedPhones,
  togglePhoneReveal,
  triggerAutoReassignSLA,
  isReassigningSLA,
  onOpenCall,
  onOpenHistory,
  onStatusChange,
  escalatedLeads,
  staffList,
  onAssignMissedLead
}: LeadsListViewProps) {
  const [asOf,setAsOf]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setAsOf(Date.now()),30000);return()=>clearInterval(timer);},[]);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const isSuperOrAdmin =
    currentUser?.role === "Admin" ||
    currentUser?.role === "Super Admin" ||
    currentUser?.role === "HR" ||
    currentUser?.role === "Super HR" ||
    false /* username exceptions removed */ ||
    false /* username exceptions removed */;

  const cleanPhone = (phone: unknown) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return digitsOnly;
    return "88" + digitsOnly;
  };

  // 🎯 ১. সরাসরি সংক্ষিপ্ত মেসেজ সহ WhatsApp রি-ডাইরেক্ট (কোনো টেমপ্লেট পপআপ ছাড়া)
  const handleDirectWhatsApp = (lead: LeadListRecord) => {
    const phone = cleanPhone(lead.mobile);
    if (!phone) {
      toast.error("মোবাইল নম্বর পাওয়া যায়নি!");
      return;
    }

    const staffName = currentUser?.name || currentUser?.username || "Executive";
    const targetCountry = lead.target_country || "বিদেশ";
    const msg = `আসসালামু আলাইকুম *${lead.name}* ভাই, আমি আল ইসলাহ ইন্টারন্যাশনাল (RL-1628) থেকে *${staffName}* বলছি। আপনার *${targetCountry}* ভিসা আবেদনের বিষয়ে বিস্তারিত তথ্য জানাতে যোগাযোগ করেছি।`;

    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, "_blank");
  };

  const maskPhone = (phone: string, leadId: number) => {
    if (revealedPhones[leadId]) return phone;
    if (!phone || phone.length < 11) return phone;
    return phone.slice(0, 4) + "***" + phone.slice(-4);
  };

  // ১-ক্লিক শুধু নম্বর কপি
  const handleQuickCopy = (lead: LeadListRecord) => {
    const mobileToCopy = (lead.mobile || "").trim();
    if (!mobileToCopy) return;

    navigator.clipboard.writeText(mobileToCopy);
    setCopiedId(lead.id);
    toast.success(`📋 নম্বর কপি হয়েছে: ${mobileToCopy}`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDurationStr = (seconds: number) => {
    if (!seconds) return "0s";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return m > 0 ? `${m}m ${s}s` : `${s}s`;
  };

  const formatResponseTime = (mins: number) => {
    if (mins < 1) return "Instant (<1m)";
    if (mins < 60) return `${mins} Min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const getResponseColor = (mins: number) => {
    if (mins <= 3) return "text-ink-emerald-600 bg-surface-emerald-50 px-1 rounded font-black";
    if (mins <= 5) return "text-ink-blue-600 bg-surface-blue-50 px-1 rounded font-bold";
    return "text-ink-red-500 bg-surface-red-50 px-1 rounded font-bold";
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Verified": return "bg-surface-purple-50 text-ink-purple-700 border-line-purple-200";
      case "New": return "bg-surface-yellow-50 text-ink-yellow-700 border-line-yellow-200";
      case "Contacted": return "bg-surface-blue-50 text-ink-blue-700 border-line-blue-200";
      case "Interested": return "bg-surface-green-50 text-ink-green-700 border-line-green-200";
      case "Will Visit Office": return "bg-surface-amber-50 text-ink-amber-700 border-line-amber-200";
      case "Not Interested": return "bg-surface-red-50 text-ink-red-700 border-line-red-200";
      default: return "bg-surface-gray-50 text-ink-gray-700 border-line-gray-200";
    }
  };

  const getSourceBadge = (source: string) => {
    switch (source) {
      case "apply_verified": return <span className="bg-surface-purple-100 text-ink-purple-700 border border-line-purple-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">Web Verified</span>;
      case "paid_leads": return <span className="bg-surface-orange-100 text-ink-orange-700 border border-line-orange-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">Paid Ad</span>;
      case "recycled_lead": return <span className="bg-surface-emerald-100 text-ink-emerald-800 border border-line-emerald-300 px-2 py-0.5 rounded text-xs print:text-[9px] font-black uppercase">♻️ Recycled</span>;
      case "remote_apply": return <span className="bg-surface-indigo-100 text-ink-indigo-800 border border-line-indigo-300 px-2 py-0.5 rounded text-xs print:text-[9px] font-black uppercase">💻 Remote</span>;
      case "web": return <span className="bg-surface-teal-100 text-ink-teal-700 border border-line-teal-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">Organic Web</span>;
      case "manual_assigned": return <span className="bg-surface-blue-100 text-ink-blue-700 border border-line-blue-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">Manual</span>;
      default: return <span className="bg-surface-gray-100 text-ink-gray-700 border border-line-gray-200 px-2 py-0.5 rounded text-xs print:text-[9px] font-bold uppercase">{source || "Unknown"}</span>;
    }
  };

  const renderSLACountdown = (createdAt: string, status: string) => {
    if (status !== "New") return null;

    const elapsedMins = (asOf - new Date(createdAt).getTime()) / (1000 * 60);
    // 🚀 আপডেট: ২০ মিনিট থেকে বাড়িয়ে ৩০ মিনিট করা হয়েছে
    const remainingMins = Math.max(0, Math.round(30 - elapsedMins));

    if (remainingMins === 0) {
      return (
        <button
          onClick={(e) => {
            e.stopPropagation();
            triggerAutoReassignSLA();
          }}
          disabled={isReassigningSLA}
          className="text-xs print:text-[9px] font-black bg-action-red-600 hover:bg-red-700 text-white px-2 py-0.5 rounded-md uppercase animate-pulse flex items-center gap-1 w-fit cursor-pointer shadow-sm transition active:scale-95"
          title="Click to trigger instant reassignment"
        >
          {isReassigningSLA ? <Loader2 size={10} className="animate-spin" /> : <AlertTriangle size={10} />}
          SLA Expired (Reassign Now)
        </button>
      );
    }

    return (
      <span
        className={`text-xs print:text-[9px] font-black px-2 py-0.5 rounded-md uppercase flex items-center gap-1 w-fit ${
          remainingMins <= 5
            ? "bg-action-red-500 text-white animate-pulse"
            : "bg-surface-amber-100 text-ink-amber-900 border border-line-amber-300"
        }`}
      >
        <Clock size={10} /> ⏳ {remainingMins}m বাকি (কল করুন!)
      </span>
    );
  };

  return (
    <>
      {isSuperOrAdmin && escalatedLeads.length > 0 && (
        <div className="mb-8 bg-surface-red-50 border-2 border-line-red-200 rounded-2xl p-4 md:p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <span className="text-2xl">⚠️</span>
            <h2 className="text-lg font-black text-ink-red-700 uppercase tracking-wide">Missed Leads (Action Required)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {escalatedLeads.map((lead, index) => (
              <div key={index} className="bg-surface-white border border-line-red-100 p-4 rounded-xl shadow-sm hover:shadow-md transition">
                <h3 className="font-extrabold text-ink-gray-800 uppercase">{lead.full_name}</h3>
                <p className="text-sm font-mono font-bold text-ink-red-700 mt-1">{lead.phone_number}</p>
                <select
                  onChange={(e) => onAssignMissedLead(lead, e.target.value)}
                  className="w-full border border-line-gray-200 bg-surface-gray-50 p-2 mt-4 rounded-lg text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="">+ Assign To Active Staff...</option>
                  {staffList.map((s) => (
                    <option key={s.username} value={s.username}>{s.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && leads.length === 0 ? (
        <div className="text-center py-20 text-ink-gray-600 font-bold animate-pulse">OPTIMIZING CALL DATA...</div>
      ) : leads.length === 0 ? (
        <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-surface-white rounded-3xl border">
          <span className="text-5xl">📭</span>
          <p className="text-ink-gray-500 font-bold text-lg uppercase">কোনো লিড পাওয়া যায়নি!</p>
        </div>
      ) : (
        <>
          {/* Desktop Table View */}
          <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-surface-gray-50 text-ink-gray-600 font-bold border-b text-xs print:text-[10px] uppercase tracking-wider">
                <tr>
                  <th className="px-6 py-4 w-10">SL</th>
                  <th className="px-6 py-4">Client Details</th>
                  <th className="px-6 py-4">Call Info & Notes</th>
                  {isSuperOrAdmin && <th className="px-6 py-4">Assigned</th>}
                  <th className="px-6 py-4 text-center">Status</th>
                  <th className="px-6 py-4 text-center">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-gray-100">
                {leads.map((item, index) => (
                  <tr key={item.id} className="hover:bg-surface-blue-50/50 transition">
                    <td className="px-6 py-4 text-gray-300 font-mono font-bold">{page * limit + index + 1}</td>

                    <td className="px-6 py-4">
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-ink-gray-800 uppercase flex items-center gap-1.5">
                            {item.name}
                            <button onClick={() => onOpenHistory(item)} className="text-ink-gray-600 hover:text-ink-blue-600 transition cursor-pointer" title="View Call Timeline">
                              <History size={14} />
                            </button>
                            <button
                              onClick={() => handleQuickCopy(item)}
                              className="text-ink-gray-600 hover:text-ink-emerald-600 transition cursor-pointer p-0.5"
                              title="Copy Mobile Number"
                            >
                              {copiedId === item.id ? <CheckCheck size={14} className="text-ink-emerald-700" /> : <Copy size={13} />}
                            </button>
                          </span>
                          {getSourceBadge(item.source)}
                        </div>

                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-ink-blue-700 font-mono font-bold">
                            {maskPhone(item.mobile, item.id)}
                          </span>
                          <button onClick={() => togglePhoneReveal(item.id)} className="text-ink-gray-600 hover:text-ink-slate-700 transition cursor-pointer" title="Reveal Phone">
                            {revealedPhones[item.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        </div>

                        {renderSLACountdown(item.created_at, item.status)}
                        <ApplyLeadDetails lead={item} />

                        <span className="text-xs text-ink-gray-600 font-semibold">
                          📅 {new Date(item.created_at).toLocaleDateString()} • 🌍 {item.target_country || item.country || "দেশ উল্লেখ নেই"}
                        </span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      {item.latestLog ? (
                        <div className="flex flex-col gap-1 text-xs">
                          <span className="font-bold text-ink-slate-700">Response: {item.latestLog.call_status}</span>
                          <span className="text-ink-slate-500 font-medium">⏱️ Duration: {formatDurationStr(item.latestLog.duration_seconds)}</span>
                          <span className="text-ink-slate-500 font-medium">
                            ⚡ Speed: <span className={getResponseColor(item.responseTimeMins)}>{formatResponseTime(item.responseTimeMins)}</span>
                          </span>

                          {item.next_followup_date && (
                            <span className="text-ink-orange-700 font-bold">
                              📅 Follow-up: {new Date(item.next_followup_date).toLocaleDateString("en-GB")}
                            </span>
                          )}

                          {item.visit_date && (
                            <span className="text-ink-amber-700 font-bold bg-surface-amber-50 px-2 py-0.5 rounded w-fit">
                              🏢 Visit: {new Date(item.visit_date).toLocaleDateString("en-GB")}
                            </span>
                          )}

                          {item.latestLog.note && (
                            <span className="text-ink-slate-500 truncate max-w-[200px]" title={item.latestLog.note}>
                              📝 Note: {item.latestLog.note}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-ink-slate-600 font-medium">No calls yet</span>
                      )}
                    </td>

                    {isSuperOrAdmin && (
                      <td className="px-6 py-4 font-bold text-ink-gray-700 text-xs">
                        <span className="bg-surface-gray-100 px-2 py-1 rounded">{item.assigned_to}</span>
                      </td>
                    )}

                    <td className="px-6 py-4 text-center">
                      <select
                        value={item.status || "New"}
                        onChange={(e) => onStatusChange(item.id, e.target.value)}
                        className={`px-3 py-1.5 rounded-full text-xs print:text-[10px] font-black cursor-pointer border shadow-sm outline-none transition ${getStatusColor(item.status)}`}
                      >
                        <option value="New">NEW</option>
                        <option value="Verified">VERIFIED</option>
                        <option value="Contacted">CALL</option>
                        <option value="Interested">HOT</option>
                        <option value="Will Visit Office">OFFICE</option>
                        <option value="Not Interested">NO</option>
                      </select>
                    </td>

                    <td className="px-6 py-4 text-center">
                      <div className="flex justify-center gap-2">
                        <button
                          onClick={() => onOpenCall(item)}
                          className="bg-action-blue-600 hover:bg-blue-700 text-white px-3.5 py-1.5 rounded-xl text-xs print:text-[10px] font-black uppercase tracking-widest shadow-md transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <PhoneCall size={12} /> Call
                        </button>

                        {/* 🎯 সরাসরি WhatsApp চ্যাট ওপেন বাটন */}
                        <button
                          onClick={() => handleDirectWhatsApp(item)}
                          className="w-8 h-8 flex items-center justify-center bg-surface-emerald-50 text-[#25D366] border border-line-emerald-200 rounded-xl hover:bg-surface-emerald-100 transition shadow-sm cursor-pointer"
                          title="Direct WhatsApp Message"
                        >
                          <MessageSquare size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-between items-center bg-surface-gray-50 p-4 border-t">
              <span className="text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase tracking-widest">Page {page + 1}</span>
              <div className="flex gap-2">
                <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="px-4 py-1.5 bg-surface-white border rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-surface-gray-50 cursor-pointer">
                  Prev
                </button>
                <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage((p) => p + 1)} className="px-4 py-1.5 bg-action-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30 transition hover:bg-blue-700 cursor-pointer">
                  Next
                </button>
              </div>
            </div>
          </div>

          {/* Mobile Card View */}
          <div className="md:hidden space-y-4">
            {leads.map((item) => (
              <div key={item.id} className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-emerald-200 relative min-w-0">
                <div className="absolute top-4 right-4">
                  <select
                    value={item.status || "New"}
                    onChange={(e) => onStatusChange(item.id, e.target.value)}
                    className={`px-2 py-1 rounded-lg text-xs print:text-[10px] font-black border outline-none ${getStatusColor(item.status)}`}
                  >
                    <option value="New">NEW</option>
                    <option value="Verified">VERIFIED</option>
                    <option value="Contacted">CALL</option>
                    <option value="Interested">HOT</option>
                    <option value="Will Visit Office">OFFICE</option>
                    <option value="Not Interested">NO</option>
                  </select>
                </div>

                <div className="mb-4 border-b border-dashed border-line-gray-200 pb-4 pt-7">
                  <div className="flex flex-col items-start gap-1 mb-2">{getSourceBadge(item.source)}</div>
                  <h3 className="font-black text-ink-gray-800 uppercase text-lg leading-tight tracking-tight flex items-center gap-2">
                    {item.name}
                    <button onClick={() => onOpenHistory(item)} className="text-ink-gray-600 cursor-pointer">
                      <History size={14} />
                    </button>
                    <button onClick={() => handleQuickCopy(item)} className="text-ink-gray-600 hover:text-ink-emerald-600 cursor-pointer p-0.5">
                      {copiedId === item.id ? <CheckCheck size={14} className="text-ink-emerald-700" /> : <Copy size={13} />}
                    </button>
                  </h3>

                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-ink-blue-700 font-mono font-bold text-sm">{maskPhone(item.mobile, item.id)}</p>
                    <button onClick={() => togglePhoneReveal(item.id)} className="text-ink-gray-600 cursor-pointer">
                      {revealedPhones[item.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>

                  <div className="mt-2">{renderSLACountdown(item.created_at, item.status)}</div>

                  <p className="text-ink-gray-600 text-xs print:text-[10px] font-medium mt-1">
                    📅 {new Date(item.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div className="flex justify-between text-xs print:text-[10px] font-bold text-ink-gray-600 uppercase mb-4 px-1">
                  <span>📍 Location: <span className="text-ink-gray-600">{item.target_country || item.city || item.country || "-"}</span></span>
                  <span>👤 User: <span className="text-ink-gray-600">{item.assigned_to}</span></span>
                </div>

                <div className="mb-4"><ApplyLeadDetails lead={item} /></div>

                {item.latestLog && (
                  <div className="mb-4 bg-surface-blue-50/50 p-3.5 rounded-2xl border border-line-blue-100/50">
                    <p className="text-xs print:text-[10px] text-ink-blue-700 font-black uppercase tracking-widest mb-2.5 flex items-center gap-1.5 border-b border-line-blue-100 pb-1">
                      <PhoneCall size={12} /> Last Call Details
                    </p>
                    <div className="grid grid-cols-3 gap-y-3 gap-x-2 text-xs font-medium">
                      <p>
                        <span className="text-ink-slate-600 block text-xs print:text-[9px] uppercase font-bold mb-0.5">Response</span>
                        <span className="font-bold text-ink-slate-800 truncate block pr-2">{item.latestLog.call_status}</span>
                      </p>
                      <p className="text-center border-x border-line-blue-100">
                        <span className="text-ink-slate-600 block text-xs print:text-[9px] uppercase font-bold mb-0.5">Duration</span>
                        <span className="font-bold text-ink-slate-800">{formatDurationStr(item.latestLog.duration_seconds)}</span>
                      </p>
                      <p className="text-right">
                        <span className="text-ink-slate-600 block text-xs print:text-[9px] uppercase font-bold mb-0.5">Speed</span>
                        <span className={getResponseColor(item.responseTimeMins)}>{formatResponseTime(item.responseTimeMins)}</span>
                      </p>
                      {item.next_followup_date && (
                        <p className="col-span-3 mt-1">
                          <span className="text-ink-slate-600 block text-xs print:text-[9px] uppercase font-bold mb-0.5">Follow-up Date</span>
                          <span className="font-black text-ink-orange-700 bg-surface-orange-50 px-2 py-0.5 rounded inline-block">
                            📅 {new Date(item.next_followup_date).toLocaleDateString("en-GB")}
                          </span>
                        </p>
                      )}
                    </div>
                    {item.latestLog.note && (
                      <div className="mt-3 text-xs font-medium text-ink-slate-600 bg-surface-white p-2.5 rounded-xl border border-line-slate-100 flex gap-2 items-start shadow-sm">
                        <span className="shrink-0 mt-0.5 text-ink-blue-700">📝</span>
                        <span>{item.latestLog.note}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-[2fr_1fr] gap-3">
                  <button
                    onClick={() => onOpenCall(item)}
                    className="bg-action-blue-600 text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-line-blue-100 flex justify-center items-center gap-2 active:scale-95 transition cursor-pointer"
                  >
                    <PhoneCall size={14} /> SMART CALL
                  </button>
                  <button
                    onClick={() => handleDirectWhatsApp(item)}
                    className="bg-[#087f5b] text-white py-3 rounded-2xl text-center text-xs font-black shadow-lg shadow-line-green-100 flex justify-center items-center gap-2 active:scale-95 transition cursor-pointer"
                  >
                    <MessageSquare size={14} /> WA
                  </button>
                </div>
              </div>
            ))}

            <div className="flex justify-between items-center px-2 py-4">
              <button disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="p-3 bg-surface-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition cursor-pointer">
                ⬅️
              </button>
              <span className="text-xs font-bold text-ink-gray-500 uppercase tracking-widest">Page {page + 1}</span>
              <button disabled={(page + 1) * limit >= totalCount} onClick={() => setPage((p) => p + 1)} className="p-3 bg-surface-white rounded-2xl shadow-sm border disabled:opacity-30 active:scale-95 transition cursor-pointer">
                ➡️
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
