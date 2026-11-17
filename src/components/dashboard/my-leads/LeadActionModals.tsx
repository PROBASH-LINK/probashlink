// ফাইল পাথ: src/components/dashboard/my-leads/LeadActionModals.tsx
"use client";

import type {LeadListRecord,LeadHistory,LeadUser} from './lead-types';
import { Loader2, X, MessageSquare, Sparkles, MapPin, FileText } from "lucide-react";

// ==========================================
// ১. কল হিস্ট্রি টাইমলাইন মডাল
// ==========================================
export function HistoryTimelineModal({
  isOpen,
  onClose,
  lead,
  historyLogs,
  loadingHistory
}: {
  isOpen: boolean;
  onClose: () => void;
  lead: Pick<LeadListRecord,'name'|'mobile'|'target_country'> | null;
  historyLogs: LeadHistory[];
  loadingHistory: boolean;
}) {
  if (!isOpen || !lead) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
        <div className="bg-slate-900 p-5 text-white flex justify-between items-center">
          <div>
            <p className="text-xs print:text-[10px] text-ink-slate-400 font-bold uppercase tracking-widest">Call Logs Timeline</p>
            <h3 className="font-black text-lg">{lead.name}</h3>
            <p className="text-xs text-ink-blue-400 font-mono">{lead.mobile}</p>
          </div>
          <button onClick={onClose} className="p-2 bg-white/10 hover:bg-white/20 rounded-full cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <div className="p-6 max-h-[400px] overflow-y-auto space-y-4">
          {loadingHistory ? (
            <div className="py-10 text-center">
              <Loader2 className="animate-spin text-ink-blue-700 mx-auto" />
            </div>
          ) : historyLogs.length === 0 ? (
            <p className="text-center text-ink-gray-600 font-bold py-10">কোনো পূর্ববর্তী কল হিস্ট্রি পাওয়া যায়নি।</p>
          ) : (
            historyLogs.map((log, i) => (
              <div key={i} className="border-l-2 border-blue-500 pl-4 relative pb-2">
                <div className="w-3 h-3 bg-blue-600 rounded-full absolute -left-[7px] top-1"></div>
                <div className="flex justify-between items-start">
                  <span className="font-black text-xs text-ink-slate-800">{log.call_status}</span>
                  <span className="text-xs print:text-[10px] text-ink-gray-600 font-mono">{new Date(log.created_at).toLocaleString("en-GB")}</span>
                </div>
                <p className="text-xs print:text-[11px] text-ink-gray-500 mt-1">
                  ⏱️ Duration: {log.duration_seconds || 0}s • 👤 By: {log.staff_username}
                </p>
                {log.note && (
                  <p className="text-xs bg-surface-slate-50 p-2.5 rounded-xl mt-1.5 text-ink-slate-700 font-medium border border-line-slate-100">
                    📝 {log.note}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// ২. WhatsApp কুইক টেমপ্লেট মডাল
// ==========================================
export function WhatsAppTemplateModal({
  isOpen,
  onClose,
  lead,
  currentUser
}: {
  isOpen: boolean;
  onClose: () => void;
  lead: Pick<LeadListRecord,'name'|'mobile'|'target_country'> | null;
  currentUser: LeadUser | null;
}) {
  if (!isOpen || !lead) return null;

  const cleanPhone = (phone: unknown) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  const sendWhatsAppTemplate = (templateType: string) => {
    const phone = cleanPhone(lead.mobile).replace(/\D/g, "");
    const staffName = currentUser?.name || currentUser?.username || "Executive";
    let msg = "";

    if (templateType === "requirements") {
      msg = `আসসালামু আলাইকুম *${lead.name}*!\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)* থেকে আপনার ভিসা প্রসেসিং এর জন্য প্রয়োজনীয় ডকুমেন্টস:\n\n১. মূল পাসপোর্ট (কমপক্ষে ২ বছর মেয়াদ)\n২. ৪ কপি পাসপোর্ট সাইজ ল্যাব প্রিন্ট ছবি (সাদা ব্যাকগ্রাউন্ড)\n৩. জাতীয় পরিচয়পত্র / জন্মনিবন্ধন কপি\n৪. মেডিকেল ফিটনেস রিপোর্ট\n\nকাগজপত্র রেডি করে আমাদের অফিসে যোগাযোগ করুন।\n\nশুভেচ্ছান্তে,\n*${staffName}*\n📞 ${currentUser?.phone || "01964716016"}`;
    } else if (templateType === "location") {
      msg = `আসসালামু আলাইকুম *${lead.name}*!\n\n🏢 *AL ISLAH INTERNATIONAL (RL-1628)*\n\n📍 *আমাদের অফিসের ঠিকানা:*\nআল ইসলাহ ইন্টারন্যাশনাল, স্যুট-৪/এ, পুরানা পল্টন, ঢাকা-১০০০।\n🗺️ *গুগল ম্যাপস লোকেশন:* https://maps.google.com\n\nঅফিসে আসার পূর্বে কল দিয়ে আসবেন:\n👤 *${staffName}* (📞 ${currentUser?.phone || "01964716016"})`;
    } else {
      msg = `আসসালামু আলাইকুম *${lead.name}*!\n\n🏢 *AL ISLAH INT.*-এর অধীনে *${lead.target_country || "সৌদি আরব/মালয়েশিয়া"}* ভিসার নতুন সুযোগ চলছে। আকর্ষণীয় বেতন ও দ্রুত প্রসেসিং সুবিধা রয়েছে।\n\nবিস্তারিত জানতে আমাকে WhatsApp-এ মেসেজ দিন বা কল করুন।\n\n👤 *${staffName}* | 📞 ${currentUser?.phone || "01964716016"}`;
    }

    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, "_blank");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in">
      <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
        <div className="bg-[#087f5b] p-5 text-white flex justify-between items-center">
          <div className="flex items-center gap-2">
            <MessageSquare size={20} />
            <div>
              <h3 className="font-black text-lg">Send WhatsApp Template</h3>
              <p className="text-xs text-emerald-100">{lead.name} ({lead.mobile})</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 bg-white/20 hover:bg-white/30 rounded-full cursor-pointer">
            <X size={18} />
          </button>
        </div>
        <div className="p-6 space-y-3">
          <p className="text-xs font-bold text-ink-gray-500 uppercase tracking-widest mb-2">Select a Quick Message Template:</p>
          <button
            onClick={() => sendWhatsAppTemplate("requirements")}
            className="w-full text-left p-4 rounded-2xl border-2 border-line-emerald-100 hover:border-[#25D366] hover:bg-surface-emerald-50/40 transition group cursor-pointer"
          >
            <div className="font-black text-sm text-ink-slate-800 flex items-center gap-2 group-hover:text-ink-emerald-700">
              <FileText size={16} className="text-[#25D366]" /> ১. প্রয়োজনীয় কাগজপত্র তালিকা
            </div>
            <p className="text-xs text-ink-gray-500 mt-1">পাসপোর্ট, ছবি, এনআইডি ও মেডিকেল রিকোয়ারমেন্টস মেসেজ।</p>
          </button>

          <button
            onClick={() => sendWhatsAppTemplate("location")}
            className="w-full text-left p-4 rounded-2xl border-2 border-line-emerald-100 hover:border-[#25D366] hover:bg-surface-emerald-50/40 transition group cursor-pointer"
          >
            <div className="font-black text-sm text-ink-slate-800 flex items-center gap-2 group-hover:text-ink-emerald-700">
              <MapPin size={16} className="text-[#25D366]" /> ২. অফিস লোকেশন ও আরএল লাইসেন্স
            </div>
            <p className="text-xs text-ink-gray-500 mt-1">পুরানা পল্টন অফিসের ঠিকানা, আরএল-১৬২৮ ও গুগল ম্যাপ লিংক।</p>
          </button>

          <button
            onClick={() => sendWhatsAppTemplate("offer")}
            className="w-full text-left p-4 rounded-2xl border-2 border-line-emerald-100 hover:border-[#25D366] hover:bg-surface-emerald-50/40 transition group cursor-pointer"
          >
            <div className="font-black text-sm text-ink-slate-800 flex items-center gap-2 group-hover:text-ink-emerald-700">
              <Sparkles size={16} className="text-[#25D366]" /> ৩. ভিসা অফার ও প্যাকেজ ইনফো
            </div>
            <p className="text-xs text-ink-gray-500 mt-1">সৌদি/মালয়েশিয়া কাজের ভিসা ও বেতনের আপডেট তথ্য।</p>
          </button>
        </div>
      </div>
    </div>
  );
}
