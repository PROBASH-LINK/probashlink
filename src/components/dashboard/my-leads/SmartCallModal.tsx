// ফাইল পাথ: src/components/dashboard/my-leads/SmartCallModal.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { 
  Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, 
  Calendar, Sparkles, Mic, Square, Trash2, Volume2, AlertCircle 
} from "lucide-react";

const QUICK_NOTES = [
  { label: "🛂 পাসপোর্ট বানাচ্ছে", color: "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100" },
  { label: "💰 টাকা জোগাড় করছে", color: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" },
  { label: "🚗 ড্রাইভিং ভিসা আগ্রহী", color: "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100" },
  { label: "📍 অফিস ভিজিট করবে", color: "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100" },
  { label: "🏥 মেডিকেল করতে যাবে", color: "bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100" },
  { label: "👨‍👩‍👧 পরিবারের সাথে আলোচনা", color: "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100" },
  { label: "📞 পরে কল দিতে বলেছে", color: "bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100" },
  { label: "🚫 যাবে না", color: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100" },
  { label: "📴 ফোন বন্ধ", color: "bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-100" },
  { label: "❓ ভুলে নাম্বার আসছে", color: "bg-red-50 text-red-700 border-red-200 hover:bg-red-100" }
];

interface SmartCallModalProps {
  isOpen: boolean;
  onClose: () => void;
  lead: any;
  currentUser: any;
  selectedCountry: string;
  onSuccess: () => void;
}

export default function SmartCallModal({
  isOpen,
  onClose,
  lead,
  currentUser,
  selectedCountry,
  onSuccess
}: SmartCallModalProps) {
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("Talked Successfully");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  // 🎯 ৩. অডিও ভয়েস নোট রেকর্ডার স্টেটস
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (lead) {
      setCallTimer(0);
      setIsTimerRunning(false);
      setCallStartTime(null);
      setCallStatus("Talked Successfully");
      setCallNote("");
      setFollowupDate(lead.next_followup_date || "");
      setVisitDate(lead.visit_date || "");
      discardVoiceNote();
    }
  }, [lead]);

  // কল টাইমার
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isTimerRunning && callStartTime) {
      interval = setInterval(() => {
        setCallTimer(Math.floor((Date.now() - callStartTime) / 1000));
      }, 1000);
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && isTimerRunning) {
        setIsTimerRunning(false);
        setCallStartTime(null);
        toast.success("কল সম্পন্ন হয়েছে!", { icon: "⏱️" });
      }
    };

    if (isTimerRunning) {
      document.addEventListener("visibilitychange", handleVisibilityChange);
    }

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isTimerRunning, callStartTime]);

  if (!isOpen || !lead) return null;

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const cleanPhone = (phone: any) => {
    if (!phone) return "";
    const digitsOnly = String(phone).replace(/\D/g, "");
    if (digitsOnly.startsWith("88")) return "+" + digitsOnly;
    return "+88" + digitsOnly;
  };

  const handleStartCall = () => {
    setIsTimerRunning(true);
    setCallStartTime(Date.now());
    window.location.href = `tel:${cleanPhone(lead.mobile)}`;
  };

  const handleStopCall = () => {
    setIsTimerRunning(false);
    setCallStartTime(null);
  };

  // 🎙️ ৩. ভয়েস রেকর্ড শুরু করা
  const startVoiceRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = () => {
        const audioBlobObj = new Blob(audioChunksRef.current, { type: "audio/webm" });
        setAudioBlob(audioBlobObj);
        setAudioUrl(URL.createObjectURL(audioBlobObj));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
      setRecordingSeconds(0);

      recordIntervalRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 30) {
            stopVoiceRecording();
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      toast.error("মাইক্রোফোন পারমিশন পাওয়া যায়নি!");
    }
  };

  // 🎙️ ভয়েস রেকর্ড বন্ধ করা
  const stopVoiceRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    }
  };

  const discardVoiceNote = () => {
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingSeconds(0);
    if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
  };

  const addQuickNote = (tagText: string) => {
    setCallNote((prev) => (prev ? `${prev}, ${tagText}` : tagText));
  };

  // 🎯 ১. মিনিমাম কল ডিউরেশন যাচাই (Fake Call Lock)
  const isSuccessfulStatus = ["Talked Successfully", "Interested", "Will Visit Office"].includes(callStatus);
  const isDurationTooShort = callTimer < 20;

  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();

    // ১. মিনিমাম ২০ সেকেন্ড কল ডিউরেশন লক যাচাই
    if (isSuccessfulStatus && isDurationTooShort) {
      toast.error("⚠️ সফল কলের জন্য কমপক্ষে ২০ সেকেন্ড কথা বলা বাধ্যতামূলক!", {
        duration: 4000,
        icon: "🚨"
      });
      return;
    }

    setIsSavingFeedback(true);
    try {
      let finalNote = callNote;

      // ৩. অডিও রেকর্ড থাকলে তা আপলোড বা নোটে মার্ক করা
      if (audioBlob) {
        const audioFileName = `audio_notes/lead_${lead.id}_${Date.now()}.webm`;
        const { data: uploadData, error: uploadErr } = await supabase.storage
          .from("receipts")
          .upload(audioFileName, audioBlob, { contentType: "audio/webm", upsert: true });

        if (!uploadErr && uploadData) {
          const { data: pubUrl } = supabase.storage.from("receipts").getPublicUrl(audioFileName);
          finalNote = finalNote ? `${finalNote} [🎙️ Voice Note: ${pubUrl.publicUrl}]` : `[🎙️ Voice Note: ${pubUrl.publicUrl}]`;
        }
      }

      await supabase.from("lead_call_logs").insert({
        lead_id: lead.id,
        staff_username: currentUser?.username || "admin",
        duration_seconds: callTimer,
        call_status: callStatus,
        note: finalNote,
        next_followup_date: followupDate || null,
        country: selectedCountry || "Saudi Arabia"
      });

      let leadUpdate: any = {
        status:
          callStatus === "Will Visit Office"
            ? "Will Visit Office"
            : callStatus === "Interested"
            ? "Interested"
            : callStatus === "Not Interested"
            ? "Not Interested"
            : "Contacted",
        next_followup_date: followupDate || null
      };

      if (callStatus === "Will Visit Office" && visitDate) {
        leadUpdate.visit_date = visitDate;
      }

      await supabase.from("leads").update(leadUpdate).eq("id", lead.id);

      toast.success("ফিডব্যাক সফলভাবে সংরক্ষণ হয়েছে!");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error("ফিডব্যাক সংরক্ষণ ব্যর্থ হয়েছে।");
    } finally {
      setIsSavingFeedback(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md transition-all animate-in fade-in">
      <div className="bg-white w-full sm:max-w-lg rounded-t-[2.5rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[94vh] sm:max-h-[90vh] border border-slate-100 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-300">
        
        {/* হেডার */}
        <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 p-5 sm:p-6 text-white shrink-0 relative overflow-hidden">
          <div className="flex justify-between items-start relative z-10">
            <div>
              <span className="text-[10px] bg-white/20 text-blue-100 font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full inline-block mb-1.5">
                📞 Call Feedback Hub
              </span>
              <h3 className="font-black text-xl sm:text-2xl leading-tight truncate max-w-[240px] sm:max-w-[320px]">
                {lead.name}
              </h3>
              <p className="font-mono text-xs sm:text-sm font-bold text-blue-100 mt-0.5 flex items-center gap-1.5">
                <span>📱 {lead.mobile}</span>
                {lead.target_country && (
                  <span className="bg-blue-500/50 text-[10px] px-2 py-0.5 rounded-md font-sans">
                    🌍 {lead.target_country}
                  </span>
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 bg-white/15 hover:bg-white/25 rounded-full transition active:scale-90 cursor-pointer shrink-0"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* স্ক্রোলিং ফর্ম */}
        <form onSubmit={handleSaveFeedback} className="p-5 sm:p-6 overflow-y-auto space-y-4 flex-1 overscroll-contain">
          
          {/* ⏱️ টাইমার সেকশন */}
          <div className="flex justify-center my-1">
            <div
              className={`flex flex-col items-center justify-center w-28 h-28 sm:w-32 sm:h-32 rounded-full border-4 transition-all duration-300 shadow-inner ${
                isTimerRunning
                  ? "border-red-500 bg-red-50 text-red-600 animate-pulse shadow-red-200"
                  : "border-blue-100 bg-blue-50 text-blue-600 shadow-blue-100"
              }`}
            >
              <Timer size={22} className="mb-0.5 opacity-80" />
              <span className="text-2xl sm:text-3xl font-black font-mono tracking-wider">{formatTime(callTimer)}</span>
              <span className="text-[8px] sm:text-[9px] font-black uppercase tracking-widest mt-0.5 opacity-70">
                {isTimerRunning ? "Calling..." : "Duration"}
              </span>
            </div>
          </div>

          {/* 📞 স্টার্ট / এন্ড কল বাটন */}
          <div className="flex gap-2">
            {!isTimerRunning ? (
              <button
                type="button"
                onClick={handleStartCall}
                className="w-full bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <PhoneCall size={18} /> Start Call (ডায়াল করুন)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopCall}
                className="w-full bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white py-3.5 sm:py-4 rounded-2xl font-black uppercase tracking-wider text-xs sm:text-sm shadow-lg shadow-red-500/25 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <PhoneForwarded size={18} /> End Call (কল শেষ করুন)
              </button>
            )}
          </div>

          {/* 🎯 ১. মিনিমাম ডিউরেশন ওয়ার্নিং অ্যালার্ট */}
          {isSuccessfulStatus && isDurationTooShort && callTimer > 0 && (
            <div className="p-3 bg-red-50 border-2 border-red-200 rounded-xl text-red-700 text-xs font-bold flex items-center gap-2 animate-in fade-in">
              <AlertCircle size={16} className="shrink-0 text-red-600" />
              <span>সফল কলের জন্য কমপক্ষে ২০ সেকেন্ড কথা বলা বাধ্যতামূলক! (বর্তমান সময়: {callTimer}s)</span>
            </div>
          )}

          {/* 📋 কল রেসপন্স ড্রপডাউন */}
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">
              Call Response (কথোপকথনের ফলাফল)
            </label>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
              className="w-full border-2 border-slate-200 p-3.5 rounded-2xl font-bold text-sm outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition cursor-pointer text-slate-800"
            >
              <option value="Talked Successfully">✅ Talked Successfully (সফল কথা হয়েছে)</option>
              <option value="Interested">🔥 Interested (আগ্রহী / Hot Lead)</option>
              <option value="Will Visit Office">🏢 Will Visit Office (অফিসে আসবে)</option>
              <option value="No Answer">📵 No Answer (কল ধরেনি)</option>
              <option value="Switched Off">📴 Switched Off / Busy (বন্ধ / ব্যস্ত)</option>
              <option value="Call Later">⏳ Call Later (পরে কথা বলবে)</option>
              <option value="Not Interested">🚫 Not Interested (আগ্রহী নয়)</option>
              <option value="Wrong Number">❓ Wrong Number (ভুল নম্বর)</option>
            </select>
          </div>

          {/* 🏢 অফিস ভিজিট ডেট */}
          {callStatus === "Will Visit Office" && (
            <div className="bg-amber-50 p-4 rounded-2xl border-2 border-amber-200 animate-in fade-in space-y-1">
              <label className="text-[10px] font-black text-amber-800 uppercase tracking-widest block flex items-center gap-1.5">
                <Calendar size={13} /> Office Visit Date (অফিস আসার তারিখ)
              </label>
              <input
                type="date"
                required
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full border-2 border-amber-300 p-3 rounded-xl font-bold text-sm outline-none bg-white text-slate-800 cursor-pointer"
              />
            </div>
          )}

          {/* 📅 ফলো-আপ ডেট */}
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">
              Next Follow-up Date (পরবর্তী কলের তারিখ)
            </label>
            <input
              type="date"
              value={followupDate}
              onChange={(e) => setFollowupDate(e.target.value)}
              className="w-full border-2 border-slate-200 p-3 rounded-2xl font-bold text-sm outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition text-slate-800 cursor-pointer"
            />
          </div>

          {/* 🎯 ৩. ভয়েস নোট রেকর্ডার সেকশন */}
          <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Volume2 size={13} className="text-blue-600" /> ১০-সেকেন্ড ভয়েস সামারি (Audio Note)
              </span>
              {audioBlob && (
                <button
                  type="button"
                  onClick={discardVoiceNote}
                  className="text-[10px] text-red-500 font-bold flex items-center gap-1 hover:text-red-700"
                >
                  <Trash2 size={12} /> ডিলিট
                </button>
              )}
            </div>

            {!audioUrl ? (
              <div className="flex items-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 active:scale-95 transition cursor-pointer"
                  >
                    <Mic size={14} /> রেকর্ড শুরু করুন (মুখে বলুন)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 animate-pulse active:scale-95 transition cursor-pointer"
                  >
                    <Square size={14} /> রেকর্ড সম্পন্ন ({recordingSeconds}s / 30s)
                  </button>
                )}
                <span className="text-[10px] text-slate-400 font-medium">টাইপ না করে মুখে সারসংক্ষেপ বলুন</span>
              </div>
            ) : (
              <div className="p-2 bg-white rounded-xl border flex items-center gap-2">
                <audio src={audioUrl} controls className="w-full h-8" />
              </div>
            )}
          </div>

          {/* 📝 শর্ট নোট ও কুইক ট্যাগ */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 block">
              Short Note & Quick Presets (মন্তব্য ও ট্যাগ)
            </label>
            <input
              type="text"
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
              placeholder="কথাবার্তার সারসংক্ষেপ লিখুন..."
              className="w-full border-2 border-slate-200 p-3.5 rounded-2xl font-bold text-sm outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition text-slate-800"
            />

            <div className="pt-1">
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1.5 ml-1 flex items-center gap-1">
                <Sparkles size={11} className="text-amber-500" /> ১-ক্লিক রেডিমেড ট্যাগ যুক্ত করুন:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_NOTES.map((tag, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => addQuickNote(tag.label)}
                    className={`text-[11px] px-2.5 py-1 rounded-xl font-bold border transition-all active:scale-90 shadow-sm cursor-pointer ${tag.color}`}
                  >
                    + {tag.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 💾 সেভ ফিডব্যাক বাটন */}
          <div className="pt-3 pb-1">
            <button
              disabled={isSavingFeedback || isTimerRunning || callTimer === 0 || (isSuccessfulStatus && isDurationTooShort)}
              type="submit"
              className="w-full bg-slate-900 hover:bg-black disabled:bg-slate-300 disabled:shadow-none text-white py-4 rounded-2xl font-black uppercase tracking-wider text-sm shadow-xl shadow-slate-900/20 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSavingFeedback ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />} 
              Save Feedback (সংরক্ষণ করুন)
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}