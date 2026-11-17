// ফাইল পাথ: src/components/dashboard/my-leads/SmartCallModal.tsx
"use client";

import styles from "@/components/live-chat/CallOutcomeModal.module.css";
import {bindGuardedModalBack} from '@/lib/live-chat/mobile-layout';

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import {nextLeadStatus} from "@/lib/leads/call-outcome";
import toast from "react-hot-toast";
import { Loader2, X, PhoneCall, Timer, Save, PhoneForwarded, Calendar } from "lucide-react";

// 🎯 কুইক-নোট ট্যাগ লিস্ট


interface CallLead {
  id: number;
  name: string;
  mobile: string | null;
  status: string;
  country: string | null;
  target_country: string | null;
  next_followup_date: string | null;
  visit_date: string | null;
}

export type CallOutcomeInput={call_status:string;note:string;duration_seconds:number;next_followup_date:string|null;visit_date:string|null};
interface SmartCallModalProps {
  saveOutcome?: (input:CallOutcomeInput)=>Promise<void>;
  isOpen: boolean;
  previewOnly?: boolean;
  onClose: () => void;
  lead: CallLead | null;
  currentUser: { username?: string | null } | null;
  selectedCountry: string;
  onSuccess: () => void;
}

export default function SmartCallModal({
  isOpen,
  previewOnly = false,
  saveOutcome,
  onClose,
  lead,
  currentUser,
  onSuccess
}: SmartCallModalProps) {
  const saveLock=useRef(false);
  const modal=useRef<HTMLDivElement>(null);
  const [callTimer, setCallTimer] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [callStartTime, setCallStartTime] = useState<number | null>(null);

  const [callStatus, setCallStatus] = useState("");
  const [callNote, setCallNote] = useState("");
  const [followupDate, setFollowupDate] = useState(lead?.next_followup_date||"");
  const [visitDate, setVisitDate] = useState(lead?.visit_date||"");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);

  useEffect(()=>{
    if(!isOpen||!lead||!modal.current)return;
    return bindGuardedModalBack(modal.current,{
      busy:()=>saveLock.current||isSavingFeedback,
      dirty:()=>Boolean(callStatus||callNote.trim()||callTimer||isTimerRunning||followupDate!==(lead.next_followup_date||'')||visitDate!==(lead.visit_date||'')),
      close:onClose,
      unsaved:()=>toast('Save the call outcome or use Close to discard your changes.',{id:'call-outcome-unsaved'}),
    });
  },[isOpen,lead,isSavingFeedback,callStatus,callNote,callTimer,isTimerRunning,followupDate,visitDate,onClose]);

  const [previousLead,setPreviousLead]=useState(lead);
  if(previousLead!==lead){
    setPreviousLead(lead);
    if (lead) {
      setCallTimer(0);
      setIsTimerRunning(false);
      setCallStartTime(null);
      setCallStatus("");
      setCallNote("");
      setFollowupDate(lead.next_followup_date || "");
      setVisitDate(lead.visit_date || "");
    }
  }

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

  const cleanPhone = (phone: string | null) => {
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

  // =========================================================================
  // 🚀 ১-ক্লিকে ১০০% নিশ্চিত ফিডব্যাক সেভ হ্যান্ডলার (কখনোই আটকাবে না)
  // =========================================================================
  const handleSaveFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if(saveLock.current)return;
    if (!callStatus) { toast.error("Select the actual call outcome."); return; }

    // যদি টাইমার চালু থাকে, স্বয়ংক্রিয়ভাবে থামিয়ে সময় কাউন্ট করবে
    let finalDuration = callTimer;
    if (isTimerRunning && callStartTime) {
      finalDuration = Math.max(1, Math.floor((Date.now() - callStartTime) / 1000));
      setIsTimerRunning(false);
      setCallStartTime(null);
    }

    if (previewOnly) {
      toast.success("Preview only. Changes have not been saved.");
      return;
    }
    saveLock.current=true;setIsSavingFeedback(true);
    try {
      const finalNote = callNote.trim();

      if(saveOutcome){
        await saveOutcome({call_status:callStatus,note:finalNote||'Call updated',duration_seconds:Math.min(finalDuration,86400),next_followup_date:followupDate||null,visit_date:visitDate||null});
      }else{
      // ১. কল লগ ইনসার্ট
      const {error:logError} = await supabase.from("lead_call_logs").insert({
        lead_id: lead.id,
        staff_username: currentUser?.username || "admin",
        duration_seconds: finalDuration,
        call_status: callStatus,
        note: finalNote || "Call updated",
        next_followup_date: followupDate || null,
        // RLS ties a call log to the lead's stored country, not the active filter.
        country: lead.country ?? null
      });

      if (logError) throw logError;

      // ২. লিড স্ট্যাটাস আপডেট
      const leadUpdate: { status: string; next_followup_date: string | null; visit_date?: string } = {
        status: nextLeadStatus(callStatus, lead.status),
        next_followup_date: followupDate || null
      };

      if (callStatus === "Will Visit Office" && visitDate) {
        leadUpdate.visit_date = visitDate;
      }

      const {error:updateError} = await supabase.from("leads").update(leadUpdate).eq("id", lead.id).select('id').single();
      if (updateError) throw updateError;
      }

      toast.success("Call outcome saved.", { icon: "✅" });
      onSuccess();
      onClose();
    } catch (err) {
      console.error("Save feedback error:", err);
      toast.error("Could not save. Please try again.");
    } finally {
      saveLock.current=false;setIsSavingFeedback(false);
    }
  };

  return (
    <div className={styles.backdrop} data-probashlink-modal-backdrop>
      <div ref={modal} data-probashlink-back-modal role="dialog" aria-modal="true" aria-label="Call outcome" className={styles.dialog}>

        {/* 🌟 কমপ্যাক্ট আধুনিক হেডার */}
        <div className={styles.header}>
          <div className={styles.heading}><span className={styles.headingIcon}><PhoneCall size={21} strokeWidth={1.8} /></span><h3>Call outcome</h3></div>
          <button
            aria-label="Close" disabled={isSavingFeedback} onClick={()=>{if(!saveLock.current)onClose();}}
            className="p-2 bg-white/15 hover:bg-white/25 rounded-full transition active:scale-90 cursor-pointer shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* 📜 স্ক্রোলিং ফর্ম বডি */}
        <form onSubmit={handleSaveFeedback} className={styles.form}>

          {/* 📞 কমপ্যাক্ট কল ডায়ালার ও লাইভ টাইমার বার */}
          <div className={styles.timerStrip}>
            <div className="flex items-center gap-2 pl-1">
              <div className={`p-2 rounded-xl flex items-center justify-center ${isTimerRunning ? "bg-surface-red-100 text-ink-red-600 animate-pulse" : "bg-surface-blue-100 text-ink-blue-600"}`}>
                <Timer size={18} />
              </div>
              <div>
                <span className="text-lg font-black font-mono tracking-wider block text-ink-slate-800 leading-tight">
                  {formatTime(callTimer)}
                </span>
                <span className="text-xs print:text-[9px] font-bold uppercase text-ink-slate-600">
                  {isTimerRunning ? "Elapsed time" : "Elapsed time"}
                </span>
              </div>
            </div>

            {!isTimerRunning ? (
              <button
                type="button"
                onClick={handleStartCall}
                className="bg-action-emerald-500 hover:bg-action-emerald-600 text-white px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-emerald-500/20 active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneCall size={14} /> Start call
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopCall}
                className="bg-action-rose-500 hover:bg-action-rose-600 text-white px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-rose-500/20 active:scale-95 transition flex items-center gap-1.5 cursor-pointer"
              >
                <PhoneForwarded size={14} /> Stop timer
              </button>
            )}
          </div>

          {/* 📋 কল রেসপন্স ড্রপডাউন */}
          <div className="space-y-1">
            <label className={styles.label}>
              Outcome
            </label>
            <select
              value={callStatus}
              onChange={(e) => setCallStatus(e.target.value)}
               className={styles.input}
            >
              <option value="" disabled>ফলাফল নির্বাচন করুন</option>
              <option value="Talked Successfully">কথা হয়েছে</option>
              <option value="Interested">আগ্রহী</option>
              <option value="Will Visit Office">অফিসে আসবে</option>
              <option value="No Answer">ধরেনি</option>
              <option value="Switched Off">বন্ধ / ব্যস্ত</option>
              <option value="Call Later">পরে কথা বলবে</option>
              <option value="Not Interested">আগ্রহী নয়</option>
              <option value="Wrong Number">ভুল নম্বর</option>
            </select>
          </div>

          {/* 🏢 অফিস ভিজিট ডেট (যদি Will Visit Office সিলেক্ট হয়) */}
          {callStatus === "Will Visit Office" && (
            <div className="bg-surface-amber-50 p-3 rounded-xl border border-line-amber-200 animate-in fade-in space-y-1">
              <label className={styles.label}>
                <Calendar size={12} /> Office visit date
              </label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                 className={styles.input}
              />
            </div>
          )}

          {/* 📅 ফলো-আপ ডেট + ১-ক্লিক কুইক ডেট বাটন */}
          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className={styles.label}>
                Next follow-up
              </label>
              {followupDate && (
                <button
                  type="button"
                  onClick={() => setFollowupDate("")}
                  className="text-xs print:text-[10px] text-ink-red-700 font-bold hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            <input
              type="date"
              value={followupDate}
              onChange={(e) => setFollowupDate(e.target.value)}
               className={styles.input}
            />

            {/* ⚡ ১-ক্লিক দ্রুত তারিখ সিলেক্টর */}
            <div className="flex gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setQuickFollowupDate(1)}
                className={styles.dateChip}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setQuickFollowupDate(3)}
                className={styles.dateChip}
              >
                +3 days
              </button>
              <button
                type="button"
                onClick={() => setQuickFollowupDate(7)}
                className={styles.dateChip}
              >
                +7 days
              </button>
            </div>
          </div>

          {/* 📝 শর্ট Notes ও কুইক ট্যাগ */}
          <div className="space-y-1.5">
            <label className={styles.label}>
              Notes
            </label>
            <textarea
              rows={3}
              value={callNote}
              onChange={(e) => setCallNote(e.target.value)}
              placeholder="Add a brief summary of the conversation…"
               className={styles.input}
            />


          </div>

          {/* 💾 বড় ও সবসময় সক্রিয় সেভ বাটন (Always Clickable) */}
          <div className="pt-2 pb-1">
            <button
              disabled={isSavingFeedback}
              type="submit"
              className={styles.save}
            >
              {isSavingFeedback ? (
                <>
                  <Loader2 className="animate-spin" size={16} /> Saving…
                </>
              ) : (
                <>
                  <Save size={16} /> Save outcome
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
