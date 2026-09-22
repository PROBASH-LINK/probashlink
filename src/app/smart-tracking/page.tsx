"use client";

import { useEffect, useRef, useState } from "react";

type StageState = "pending" | "in_progress" | "completed" | "attention";

type TrackingResult = {
  found: boolean;
  visa: null | Record<
    | "medical_status"
    | "police_status"
    | "mofa_status"
    | "tasheer_status"
    | "fit_card_status"
    | "visa_status"
    | "bmet_status"
    | "ticket_status",
    StageState
  >;
  interview: boolean;
  afterKsa: boolean;
  passportReturned: boolean;
};

const timelineSteps = [
  { label: "Medical Status", key: "medical_status", bn: "মেডিকেল" },
  { label: "Police Clearance", key: "police_status", bn: "পুলিশ ক্লিয়ারেন্স" },
  { label: "Mofa Attestation", key: "mofa_status", bn: "মোফা" },
  { label: "Biometric Finger", key: "tasheer_status", bn: "বায়োমেট্রিক ফিঙ্গার" },
  { label: "Fit Card Status", key: "fit_card_status", bn: "ফিট কার্ড" },
  { label: "Visa Stamping", key: "visa_status", bn: "ভিসা স্ট্যাম্পিং" },
  { label: "Manpower (BMET)", key: "bmet_status", bn: "ম্যানপাওয়ার" },
  { label: "Flight Ticket", key: "ticket_status", bn: "ফ্লাইট টিকেট" },
] as const;

const stagePresentation: Record<StageState, { label: string; border: string; text: string; bg: string; icon: string }> = {
  pending: { label: "Pending", border: "border-gray-200", text: "text-gray-500", bg: "bg-gray-50", icon: "🕒" },
  in_progress: { label: "In progress", border: "border-blue-200", text: "text-[#1877F2]", bg: "bg-[#F0F8FF]", icon: "⏳" },
  completed: { label: "Completed", border: "border-green-200", text: "text-[#42b72a]", bg: "bg-green-50", icon: "✅" },
  attention: { label: "Needs attention", border: "border-red-200", text: "text-red-600", bg: "bg-red-50", icon: "❌" },
};

export default function SmartTrackingPage() {
  const [passportNo, setPassportNo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    synthRef.current = window.speechSynthesis;
    return () => {
      requestRef.current?.abort();
      synthRef.current?.cancel();
    };
  }, []);

  const speakStatus = (visa: NonNullable<TrackingResult["visa"]>) => {
    if (!synthRef.current) return;

    const completedSteps = timelineSteps.filter((step) => visa[step.key] === "completed");
    const nextStep = timelineSteps.find((step) => visa[step.key] !== "completed");
    let script = "আসসালামু আলাইকুম। আল ইসলাহ ইন্টারন্যাশনালের ট্র্যাকিংয়ে আপনাকে স্বাগতম। ";
    script += completedSteps.length
      ? `${completedSteps.map((step) => step.bn).join(", ")} সম্পন্ন হয়েছে। `
      : "প্রক্রিয়া এখনো শুরু হয়নি। ";
    script += nextStep
      ? `পরবর্তী ধাপ: ${nextStep.bn}। বিস্তারিত জানতে অফিসে যোগাযোগ করুন।`
      : "সব ধাপ সম্পন্ন হয়েছে।";

    synthRef.current.cancel();
    const utterance = new SpeechSynthesisUtterance(script);
    utterance.lang = "bn-BD";
    utterance.rate = 0.9;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    synthRef.current.speak(utterance);
  };

  const handleManualSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const passport = passportNo.trim().toUpperCase();
    setError("");
    setResult(null);
    synthRef.current?.cancel();
    setIsSpeaking(false);

    if (!/^[A-Z0-9]{6,15}$/.test(passport)) {
      setError("Enter a valid passport number (6–15 letters or numbers).");
      return;
    }

    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);

    try {
      const response = await fetch("/api/public/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passport }),
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error("Unable to load tracking status.");
      const data = (await response.json()) as TrackingResult;
      if (!data.found) {
        setError("No record found.");
      } else {
        setResult(data);
        if (data.visa) speakStatus(data.visa);
      }
    } catch {
      if (!controller.signal.aborted) setError("Unable to load tracking status. Please try again.");
    } finally {
      if (requestRef.current === controller) setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-700 rounded-3xl p-6 md:p-10 text-white shadow-xl mb-8 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-10 rounded-full -mr-10 -mt-10" />
        <h1 className="text-2xl md:text-3xl font-black mb-2 tracking-tight">🔍 Smart Tracking AI</h1>
        <p className="text-blue-100 text-sm opacity-90">Check your application progress and hear the update.</p>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 mb-8">
        <form onSubmit={handleManualSearch} className="flex gap-3">
          <input
            type="text"
            placeholder="Enter Passport Number..."
            aria-label="Passport number"
            autoComplete="off"
            maxLength={15}
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 transition-all uppercase"
            value={passportNo}
            onChange={(event) => setPassportNo(event.target.value)}
          />
          <button disabled={loading} type="submit" className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg shadow-blue-200 disabled:opacity-50 flex items-center gap-2">
            {loading ? <span className="animate-spin text-xl">↻</span> : "Track"}
          </button>
        </form>
        {loading && <p className="mt-3 text-blue-500 text-sm font-bold text-center animate-pulse">Checking status...</p>}
        {error && <p role="alert" className="mt-3 text-red-500 font-bold text-sm text-center bg-red-50 p-2 rounded-lg">{error}</p>}
        <p className="mt-3 text-xs text-slate-500">Only progress is shown here. Contact the office for appointment details or documents.</p>
      </div>

      {result && (
        <div className="space-y-8" aria-live="polite">
          {result.visa && (
            <section>
              <div className="flex items-center gap-2 mb-3 px-2">
                <span className="bg-teal-600 text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">Visa Processing</span>
                <button onClick={() => speakStatus(result.visa!)} className={`flex items-center gap-1 text-xs font-bold px-3 py-1 rounded-full border transition ${isSpeaking ? "bg-orange-100 text-orange-600 border-orange-200 animate-pulse" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}>
                  {isSpeaking ? "🔊 Speaking..." : "🔈 Replay Audio"}
                </button>
              </div>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
                <h2 className="text-xs font-bold text-slate-400 uppercase mb-3 tracking-widest">Workflow Progress</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {timelineSteps.map((step) => {
                    const presentation = stagePresentation[result.visa![step.key]];
                    return (
                      <div key={step.key} className={`p-3 rounded-xl border ${presentation.border} ${presentation.bg} flex items-center justify-between`}>
                        <div>
                          <p className="text-[10px] font-bold text-slate-500 uppercase">{step.label}</p>
                          <p className={`text-xs font-black uppercase ${presentation.text}`}>{presentation.label}</p>
                        </div>
                        <span className="text-lg" aria-hidden="true">{presentation.icon}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {result.interview && (
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
              <h2 className="text-xs font-bold text-blue-600 uppercase mb-2">Interview</h2>
              <p className="font-bold text-slate-700">Appointment recorded</p>
              <p className="text-sm text-slate-500 mt-1">Contact the office for the date and time.</p>
            </section>
          )}

          {result.afterKsa && (
            <section className="bg-white p-6 rounded-2xl shadow-sm border border-green-100">
              <h2 className="text-xs font-bold text-green-600 uppercase mb-2">After KSA</h2>
              <p className="font-bold text-slate-700">Record available</p>
              <p className="text-sm text-slate-500 mt-1">Contact the office for further details.</p>
            </section>
          )}

          {result.passportReturned && (
            <section className="bg-red-50/50 p-6 rounded-2xl shadow-sm border border-red-100">
              <h2 className="text-xs font-bold text-red-600 uppercase mb-2">Passport Return</h2>
              <p className="font-bold text-slate-700">Return recorded</p>
              <p className="text-sm text-slate-500 mt-1">Contact the office for further details.</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
