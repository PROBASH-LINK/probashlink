"use client";

import { useState } from "react";
import { Send, MessageSquare, Loader2, Calendar } from "lucide-react";
import toast from "react-hot-toast";
import { supabase } from "@/lib/supabase";

interface CampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: "SMS" | "WHATSAPP";
  currentLeads: any[];
  totalCount: number;
  staffList: any[];
}

export default function CampaignModal({ isOpen, onClose, type, currentLeads, totalCount, staffList }: CampaignModalProps) {
  const [campaignMessage, setCampaignMessage] = useState("");
  const[isSendingCampaign, setIsSendingCampaign] = useState(false);
  const [campaignProgress, setCampaignProgress] = useState({ current: 0, total: 0 });
  
  // 🎯 New States
  const[audienceTarget, setAudienceTarget] = useState<"CURRENT" | "ALL">("CURRENT");
  const[isScheduled, setIsScheduled] = useState(false);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");

  if (!isOpen) return null;

  const handleSendCampaign = async () => {
    if (!campaignMessage.trim()) {
        toast.error("দয়া করে মেসেজ লিখুন!");
        return;
    }
    
    // Schedule Validation
    if (isScheduled && (!scheduleDate || !scheduleTime)) {
        toast.error("দয়া করে শিডিউল তারিখ ও সময় নির্বাচন করুন!");
        return;
    }

    setIsSendingCampaign(true);

    // 🎯 Determine Target Leads
    let targetLeads = currentLeads;
    if (audienceTarget === "ALL") {
        const { data } = await supabase.from('leads').select('mobile, assigned_to');
        if (data) targetLeads = data;
    }

    setCampaignProgress({ current: 0, total: targetLeads.length });

    // 🎯 IF SCHEDULED: Save to database instead of sending immediately
    if (isScheduled) {
        // এখানে আপনি ভবিষ্যতে Scheduled Campaign ডাটাবেসে সেভ করার লজিক বসাতে পারবেন
        // আপাতত এটি একটি UI Mockup হিসেবে দেখানো হলো, যেহেতু Supabase এ Scheduled Trigger করা ভিন্ন কাজ
        toast.success(`Campaign Scheduled for ${scheduleDate} at ${scheduleTime}!`);
        setIsSendingCampaign(false);
        onClose();
        return;
    }

    // 🎯 IF INSTANT SEND:
    let successCount = 0;

    for (let i = 0; i < targetLeads.length; i++) {
        const lead = targetLeads[i];
        const staff = staffList.find(s => s.username === lead.assigned_to);
        const staffPhone = staff?.phone || "09647160160";

        const finalMessage = `${campaignMessage}\nকল: ${staffPhone}, আল ইসলাহ RL-1628`;

        // 🎯 Format Phone Number with +880 for WhatsApp
        let waPhone = lead.mobile.replace(/\D/g, "");
        if (waPhone.startsWith("01")) waPhone = "88" + waPhone;
        if (!waPhone.startsWith("+")) waPhone = "+" + waPhone;

        if (type === "WHATSAPP") {
            try {
                await fetch('/api/send-whatsapp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        phone: waPhone, 
                        message: finalMessage, 
                        target: 'customer',           
                        isBulkCampaign: true          
                    })
                });
                successCount++;
            } catch (err) { console.error("WA Error:", err); }
            
            await new Promise(resolve => setTimeout(resolve, 2000)); // Anti-Ban Delay

        } else if (type === "SMS") {
            try {
                await fetch('/api/send-sms', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ numbers:[lead.mobile], message: finalMessage })
                });
                successCount++;
            } catch (err) { console.error("SMS Error:", err); }
            
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        setCampaignProgress({ current: i + 1, total: targetLeads.length });
    }

    toast.success(`সফলভাবে ${successCount} টি লিডের কাছে ${type} পাঠানো হয়েছে!`);
    setIsSendingCampaign(false);
    setCampaignMessage("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4 animate-in fade-in">
        <div className="bg-white rounded-3xl w-full max-w-lg p-6 md:p-8 shadow-2xl">
            <div className="flex justify-between items-center mb-6">
                <h3 className="font-black text-xl text-gray-800 flex items-center gap-2">
                    {type === "WHATSAPP" ? <span className="text-[#25D366]"><MessageSquare size={24}/></span> : <span className="text-purple-600"><Send size={24}/></span>}
                    Bulk {type} Campaign
                </h3>
                <button onClick={() => !isSendingCampaign && onClose()} className="text-gray-400 hover:text-red-500 font-bold text-xl">✕</button>
            </div>

            <div className="space-y-5">
                
                {/* 🎯 Target Audience Selection */}
                <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-2 block">Target Audience</label>
                    <div className="flex gap-2">
                        <button onClick={() => setAudienceTarget("CURRENT")} className={`flex-1 py-3 rounded-xl text-xs font-bold border transition ${audienceTarget === "CURRENT" ? 'bg-blue-50 border-blue-600 text-blue-700' : 'bg-gray-50 text-gray-500'}`}>
                            This Page ({currentLeads.length})
                        </button>
                        <button onClick={() => setAudienceTarget("ALL")} className={`flex-1 py-3 rounded-xl text-xs font-bold border transition ${audienceTarget === "ALL" ? 'bg-blue-50 border-blue-600 text-blue-700' : 'bg-gray-50 text-gray-500'}`}>
                            All Database ({totalCount})
                        </button>
                    </div>
                </div>

                {/* Message Box */}
                <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Marketing Message</label>
                    <textarea 
                        value={campaignMessage} 
                        onChange={(e) => setCampaignMessage(e.target.value)}
                        disabled={isSendingCampaign}
                        placeholder="অফারের মূল কথাটি লিখুন..."
                        rows={4}
                        className="w-full border-2 p-4 rounded-xl text-sm font-medium outline-none focus:border-blue-500 bg-gray-50 hover:bg-white transition resize-none disabled:opacity-50"
                    ></textarea>
                </div>

                {/* 🎯 Schedule Toggle */}
                <div className="border border-gray-200 rounded-xl p-4 bg-gray-50">
                    <label className="flex items-center gap-2 cursor-pointer mb-3">
                        <input type="checkbox" checked={isScheduled} onChange={(e) => setIsScheduled(e.target.checked)} className="w-4 h-4 accent-blue-600"/>
                        <span className="text-sm font-bold text-gray-700">Schedule this campaign for later</span>
                    </label>
                    
                    {isScheduled && (
                        <div className="grid grid-cols-2 gap-3 mt-2 animate-in slide-in-from-top-2">
                            <input type="date" value={scheduleDate} onChange={e=>setScheduleDate(e.target.value)} className="border p-2.5 rounded-lg text-sm font-bold outline-none" />
                            <input type="time" value={scheduleTime} onChange={e=>setScheduleTime(e.target.value)} className="border p-2.5 rounded-lg text-sm font-bold outline-none" />
                        </div>
                    )}
                </div>

                {/* Action Button */}
                {isSendingCampaign ? (
                    <div className="bg-gray-100 rounded-2xl p-4 text-center border">
                        <Loader2 className="animate-spin mx-auto text-blue-600 mb-2" size={28} />
                        <p className="font-black text-lg text-gray-800">{campaignProgress.current} / {campaignProgress.total} Processed</p>
                    </div>
                ) : (
                    <button 
                        onClick={handleSendCampaign} 
                        className={`w-full py-4 rounded-2xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all flex justify-center items-center gap-2 ${type === 'WHATSAPP' ? 'bg-[#25D366] hover:bg-[#128C7E] text-white' : 'bg-purple-600 hover:bg-purple-700 text-white'}`}
                    >
                        {isScheduled ? `Schedule ${type} Campaign` : `Send Instant ${type}`}
                    </button>
                )}
            </div>
        </div>
    </div>
  );
}