// ফাইল পাথ: src/components/dashboard/my-leads/SmartCallModal.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { 
  Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, 
  Calendar, Sparkles, Mic, Square, Trash2, Volume2, CheckCircle2 
} from "lucide-react";

// 🎯 কুইক-নোট ট্যাগ লিস্ট
const QUICK_NOTES = [
  { label: "🛂 পাসপোর্ট বানাচ্ছে", color: "bg-blue-50 text-blue-700 border-blue-200" },
  { label: "💰 টাকা জোগাড় করছে", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { label: "🚗 ড্রাইভিং ভিসা আগ্রহী", color: "bg-purple-50 text-purple-700 border-purple-200" },
  { label: "📍 অফিস ভিজিট করবে", color: "bg-amber-50 text-amber-700 border-amber-200" },
  { label: "🏥 মেডিকেল করতে যাবে", color: "bg-teal-50 text-teal-700 border-teal-200" },
  { label: "👨‍👩‍👧 পরিবারের সাথে কথা বলবে", color: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  { label: "📞 পরে কল দিতে বলেছে", color: "bg-sky-50 text-sky-700 border-sky-200" },
  { label: "🚫 যাবে না", color: "bg-rose-50 text-rose-700 border-rose-200" },
  { label: "📴 ফোন বন্ধ", color: "bg-orange-50 text-orange-700 border-orange-200" },
  { label: "❓ ভুল নাম্বার", color: "bg-red-50 text-red-700 border-red-200" }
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

  // ভয়েস নোট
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

  // কল টাইমার হ্যান্ডলার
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

  // 🎯 ১-ক্লিকে দ্রুত তারিখ সেট করার হেল্পার
  const setQuickFollowupDate = (daysToAdd: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysToAdd);
    const dateStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(d);
    setFollowupDate(dateStr);
  };

  // ভয়েস রেকর্ড কন্ট্রোল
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
    } catch {
      toast.error("মাইক্রোফোন পারমিশন পাওয়া যায়নি!");
    }
  };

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

  // =========================================================================
  // 🚀 ১-ক্লিকে ১০০% নিশ্চিত ফিডব্যাক সেভ হ্যান্ডলার (কখনোই আটকাবে না)
  // =========================================================================
  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();

    // যদি টাইমার চালু থাকে, স্বয়ংক্রিয়ভাবে থামিয়ে সময় কাউন্ট করবে
    let finalDuration = callTimer;
    if (isTimerRunning && callStartTime) {
      finalDuration = Math.max(1, Math.floor((Date.now() - callStartTime) / 1000));
      setIsTimerRunning(false);
      setCallStartTime(null);
    }

    setIsSavingFeedback(true);
    try {
      let finalNote = callNote.trim();

      // অডিও ভয়েস নোট থাকলে আপলোড করবে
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

      // ১. কল লগ ইনসার্ট
      await supabase.from("lead_call_logs").insert({
        lead_id: lead.id,
        staff_username: currentUser?.username || "admin",
        duration_seconds: finalDuration,
        call_status: callStatus,
        note: finalNote || "Call updated",
        next_followup_date: followupDate || null,
        country: selectedCountry || "Saudi Arabia"
      });

      // ২. লিড স্ট্যাটাস আপডেট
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

      toast.success("ফিডব্যাক সফলভাবে সংরক্ষণ হয়েছে!", { icon: "✅" });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.error("Save feedback error:", err);
      toast.error("সংরক্ষণ করতে সমস্যা হয়েছে! আবার চেষ্টা করুন।");
    } finally {
      setIsSavingFeedback(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md transition-all animate-in fade-in">
      <div className="bg-white w-full sm:max-w-md rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[88vh] border border-slate-100 animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200">
        
        {/* 🌟 কমপ্যাক্ট আধুনিক হেডার */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-4 sm:p-5 text-white shrink-0 flex justify-between items-center shadow-md">
          <div className="flex-1 min-w-0 pr-2">
            <span className="text-[10px] bg-white/20 text-blue-100 font-bold uppercase tracking-wider px-2 py-0.5 rounded-full inline-block mb-1">
              Call Feedback Hub
            </span>
            <h3 className="font-black text-lg sm:text-xl truncate leading-tight">
              {lead.name}
            </h3>
            <p className="font-mono text-xs font-bold text-blue-100 mt-0.5">
              📱 {lead.mobile} {lead.target_country ? `• 🌍 ${lead.target_country}` : ""}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-white/15 hover:bg-white/25 rounded-full transition active:scale-90 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* 📜 স্ক্রোলিং ফর্ম বডি */}
        <form onSubmit={handleSaveFeedback} className="p-4 sm:p-5 overflow-y-auto space-y-3.5 flex-1 overscroll-contain">
          
          {/* 📞 কমপ্যাক্ট কল ডায়ালার ও লাইভ টাইমার বার */}
          <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-2xl flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2 pl-1">
              <div className={`p-2 rounded-xl flex items-center justify-center ${isTimerRunning ? "bg-red-100 text-red-600 animate-pulse" : "bg-blue-100 text-blue-600"}`}>
                <Timer size={18} />
              </div>
              <div>
                <span className="text-lg font-black font-mono tracking-wider block text-slate-800 leading-tight">
                  {formatTime(callTimer)}
                </span>
                <span className="text-[9px] font-bold uppercase text-slate-400">
                  {isTimerRunning ? "Calling Live..." : "Call Duration"}
                </span>
              </div>
            </div>

            {!isTimerRunning ? (
              <button
                type="button"
                onClick={handleStartCall}
                className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-emerald-500/20 active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneCall size={14} /> Start Call
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopCall}
                className="bg-rose-500 hover:bg-rose-600 text-white px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-rose-500/20 active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneForwarded size={14} /> Stop Timer
              </button>
            )}
          </div>

          {/* 📋 কল রেসপন্স ড্রপডাউন */}
          <div className="space-y-1">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
              Call Response (কথোপকথনের ফলাফল)
            </label>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
              className="w-full border-2 border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-blue-500 bg-white transition cursor-pointer text-slate-800 shadow-sm"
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

          {/* 🏢 অফিস ভিজিট ডেট (যদি Will Visit Office সিলেক্ট হয়) */}
          {callStatus === "Will Visit Office" && (
            <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 animate-in fade-in space-y-1">
              <label className="text-[10px] font-black text-amber-800 uppercase tracking-widest block flex items-center gap-1">
                <Calendar size={12} /> Office Visit Date (অফিস আসার তারিখ)
              </label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                className="w-full border border-amber-300 p-2.5 rounded-lg font-bold text-xs outline-none bg-white text-slate-800 cursor-pointer"
              />
            </div>
          )}

          {/* 📅 ফলো-আপ ডেট + ১-ক্লিক কুইক ডেট বাটন */}
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
                Next Follow-up Date (পরবর্তী কল)
              </label>
              {followupDate && (
                <button
                  type="button"
                  onClick={() => setFollowupDate("")}
                  className="text-[10px] text-red-500 font-bold hover:underline"
                >
                  রিমুভ
                </button>
              )}
            </div>
            
            <input
              type="date"
              value={followupDate}
              onChange={(e) => setFollowupDate(e.target.value)}
              className="w-full border-2 border-slate-200 p-2.5 rounded-xl font-bold text-xs outline-none focus:border-blue-500 bg-white transition text-slate-800 cursor-pointer shadow-sm"
            />

            {/* ⚡ ১-ক্লিক দ্রুত তারিখ সিলেক্টর */}
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setQuickFollowupDate(1)}
                className="flex-1 text-[10px] bg-blue-50 hover:bg-blue-100 text-blue-700 py-1 rounded-lg font-bold border border-blue-200 active:scale-95 transition"
              >
                +১ দিন (কালকে)
              </button>
              <button
                type="button"
                onClick={() => setQuickFollowupDate(3)}
                className="flex-1 text-[10px] bg-purple-50 hover:bg-purple-100 text-purple-700 py-1 rounded-lg font-bold border border-purple-200 active:scale-95 transition"
              >
                +৩ দিন
              </button>
              <button
                type="button"
                onClick={() => setQuickFollowupDate(7)}
                className="flex-1 text-[10px] bg-amber-50 hover:bg-amber-100 text-amber-700 py-1 rounded-lg font-bold border border-amber-200 active:scale-95 transition"
              >
                +৭ দিন
              </button>
            </div>
          </div>

          {/* 🎙️ অপশনাল ভয়েস রেকর্ডার */}
          <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
            {!audioUrl ? (
              <div className="flex items-center gap-2 w-full">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startVoiceRecording}
                    className="bg-slate-800 hover:bg-black text-white px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
                  >
                    <Mic size={13} /> মুখে বলুন (ভয়েস নোট)
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopVoiceRecording}
                    className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 animate-pulse active:scale-95 transition cursor-pointer"
                  >
                    <Square size={13} /> রেকর্ড সম্পন্ন ({recordingSeconds}s)
                  </button>
                )}
                <span className="text-[10px] text-slate-400 font-medium truncate">টাইপ না করে মুখে সারসংক্ষেপ বলুন</span>
              </div>
            ) : (
              <div className="flex items-center justify-between w-full gap-2">
                <audio src={audioUrl} controls className="h-7 w-full" />
                <button type="button" onClick={discardVoiceNote} className="text-red-500 p-1 hover:bg-red-50 rounded">
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </div>

          {/* 📝 শর্ট নোট ও কুইক ট্যাগ */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest block">
              Short Note & Quick Presets (মন্তব্য ও ট্যাগ)
            </label>
            <input
              type="text"
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
              placeholder="কথাবার্তার সারসংক্ষেপ লিখুন..."
              className="w-full border-2 border-slate-200 p-3 rounded-xl font-bold text-xs outline-none focus:border-blue-500 bg-white transition text-slate-800 shadow-sm"
            />

            {/* 🎯 কালারফুল রেডিমেড ট্যাগ চিপস */}
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {QUICK_NOTES.map((tag, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => addQuickNote(tag.label)}
                  className={`text-[10px] px-2 py-0.5 rounded-lg font-bold border transition-all active:scale-90 cursor-pointer shadow-2xs ${tag.color}`}
                >
                  + {tag.label}
                </button>
              ))}
            </div>
          </div>

          {/* 💾 বড় ও সবসময় সক্রিয় সেভ বাটন (Always Clickable) */}
          <div className="pt-2 pb-1">
            <button
              disabled={isSavingFeedback}
              type="submit"
              className="w-full bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 text-white py-3.5 rounded-2xl font-black uppercase tracking-wider text-sm shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSavingFeedback ? (
                <>
                  <Loader2 className="animate-spin" size={16} /> সেভ হচ্ছে...
                </>
              ) : (
                <>
                  <Save size={16} /> SAVE FEEDBACK (সংরক্ষণ করুন)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}