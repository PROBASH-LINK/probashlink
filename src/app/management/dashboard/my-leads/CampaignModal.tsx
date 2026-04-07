// ফাইল পাথ: src/app/management/dashboard/my-leads/CampaignModal.tsx
"use client";

import { useState } from "react";
import { Send, MessageSquare, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

interface CampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: "SMS" | "WHATSAPP";
  leads: any[];
  staffList: any[];
}

export default function CampaignModal({ isOpen, onClose, type, leads, staffList }: CampaignModalProps) {
  const [campaignMessage, setCampaignMessage] = useState("");
  const [isSendingCampaign, setIsSendingCampaign] = useState(false);
  const [campaignProgress, setCampaignProgress] = useState({ current: 0, total: 0 });

  if (!isOpen) return null;

  const handleSendCampaign = async () => {
    if (!campaignMessage.trim()) {
        toast.error("দয়া করে মেসেজ লিখুন!");
        return;
    }

    setIsSendingCampaign(true);
    setCampaignProgress({ current: 0, total: leads.length });
    let successCount = 0;

    for (let i = 0; i < leads.length; i++) {
        const lead = leads[i];
        const staff = staffList.find(s => s.username === lead.assigned_to);
        const staffPhone = staff?.phone || "09647160160";

        // 🎯 ডাইনামিক সিগনেচার (ছোট ও সাশ্রয়ী)
        const finalMessage = `${campaignMessage}\nকল: ${staffPhone}, আল ইসলাহ RL-1628`;

        if (type === "WHATSAPP") {
            try {
                await fetch('/api/send-whatsapp', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ 
                        phone: lead.mobile, 
                        message: finalMessage, 
                        target: 'customer',           
                        isBulkCampaign: true          
                    })
                });
                successCount++;
            } catch (err) { console.error("WA Error:", err); }
            
            // WhatsApp ব্যান এড়াতে Delay
            await new Promise(resolve => setTimeout(resolve, 2000));

        } else if (type === "SMS") {
            try {
                await fetch('/api/send-sms', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ numbers:[lead.mobile], message: finalMessage })
                });
                successCount++;
            } catch (err) { console.error("SMS Error:", err); }
            
            // SMS এ হালকা Delay
            await new Promise(resolve => setTimeout(resolve, 500));
        }

        setCampaignProgress({ current: i + 1, total: leads.length });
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
            
            <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl mb-5 text-sm text-blue-800 font-medium leading-relaxed">
                আপনি এখন <span className="font-black px-1.5 py-0.5 bg-blue-200 rounded">{leads.length} জন</span> কাস্টমারকে একসাথে মেসেজ পাঠাবেন। 
                <br/><br/>
                <span className="font-bold">💡 প্রো-টিপ:</span> বক্সে শুধু অফারের মূল কথাটি লিখুন। সিস্টেম নিজে থেকেই প্রতিটি মেসেজের নিচে <strong>"ওই লিড যার নামে অ্যাসাইন করা আছে, তার নাম ও নাম্বার"</strong> যুক্ত করে দিবে!
            </div>

            <div className="space-y-4">
                <div>
                    <label className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5 block">Marketing Message</label>
                    <textarea 
                        value={campaignMessage} 
                        onChange={(e) => setCampaignMessage(e.target.value)}
                        disabled={isSendingCampaign}
                        placeholder="যেমন: ফ্রি ভিসায় সৌদি যাওয়ার দারুণ সুযোগ! বিস্তারিত জানতে আজই যোগাযোগ করুন..."
                        rows={6}
                        className="w-full border-2 p-4 rounded-xl text-sm font-medium outline-none focus:border-blue-500 bg-gray-50 hover:bg-white transition resize-none disabled:opacity-50"
                    ></textarea>
                </div>

                {isSendingCampaign ? (
                    <div className="bg-gray-100 rounded-2xl p-4 text-center border">
                        <Loader2 className="animate-spin mx-auto text-blue-600 mb-2" size={28} />
                        <p className="font-black text-lg text-gray-800">{campaignProgress.current} / {campaignProgress.total} Sent</p>
                        <p className="text-[10px] font-bold text-gray-500 uppercase mt-1">Please wait, anti-spam delay is active...</p>
                    </div>
                ) : (
                    <button 
                        onClick={handleSendCampaign} 
                        className={`w-full py-4 rounded-2xl font-black uppercase tracking-widest shadow-lg active:scale-95 transition-all flex justify-center items-center gap-2 ${type === 'WHATSAPP' ? 'bg-[#25D366] hover:bg-[#128C7E] text-white' : 'bg-purple-600 hover:bg-purple-700 text-white'}`}
                    >
                        Start Marketing Campaign
                    </button>
                )}
            </div>
        </div>
    </div>
  );
}