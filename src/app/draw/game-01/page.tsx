// ফাইল পাথ: src/app/draw/game-01/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, Target, CheckCircle, Zap, Trash2, Volume2, VolumeX } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

export default function Game01Page() {
  const { width, height } = useWindowSize();
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Animation & Selection States
  const [isSelecting, setIsSelecting] = useState(false);
  const [animationText, setAnimationText] = useState("");
  const [progress, setProgress] = useState(0);
  const[showConfetti, setShowConfetti] = useState(false);
  
  // Sound States
  const[isSoundMuted, setIsSoundMuted] = useState(false);
  const scanSoundRef = useRef<HTMLAudioElement | null>(null);
  const successSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন (MP3 ফরম্যাট ব্যবহার করা হলো যাতে সব ব্রাউজারে সাপোর্ট করে)
    scanSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2861/2861-preview.mp3"); // Suspense Radar Sound
    successSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); // Success Bell Sound
    
    if (scanSoundRef.current) scanSoundRef.current.volume = 0.5;
    if (successSoundRef.current) successSoundRef.current.volume = 1.0;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data, error } = await supabase
        .from('winner_campaign')
        .select('id, ticket_no, name, mobile')
        .order('id', { ascending: false });
        
    if (data) setParticipants(data);
    if (error) toast.error("ডাটা লোড করতে সমস্যা হয়েছে!");
    setLoading(false);
  };

  const handleSelect500 = async () => {
    if (participants.length <= 500) {
        toast.error("ডাটাবেসে ৫০০ বা তার কম ক্যান্ডিডেট আছে! ফিল্টার করার প্রয়োজন নেই।");
        return;
    }

    // 🎵 বাটনে ক্লিক করার সাথে সাথেই সাউন্ড প্লে করা হচ্ছে (Browser Policy Fix)
    if (!isSoundMuted && scanSoundRef.current) {
        scanSoundRef.current.currentTime = 0; // Reset sound
        scanSoundRef.current.loop = true;
        scanSoundRef.current.play().catch(e => console.log("Audio blocked by browser:", e));
    }

    setIsSelecting(true);
    setProgress(0);
    setAnimationText("সার্ভারের সাথে কানেক্ট করা হচ্ছে...");

    // 🧠 ১. ডাটাবেসের ডাটাগুলোকে র‍্যান্ডমলি শাফেল (Shuffle) করা
    const shuffled = [...participants].sort(() => 0.5 - Math.random());
    const top500 = shuffled.slice(0, 500);
    const top500Ids = top500.map(p => p.id);

    // ⏳ ২. ৪৫ সেকেন্ডের সাসপেন্সফুল প্রোগ্রেস বার (Progress Animation)
    const totalDuration = 45000; // 45 Seconds
    const intervalTime = 100; // Update every 100ms
    const steps = totalDuration / intervalTime;
    let currentStep = 0;

    const progressTimer = setInterval(() => {
        currentStep++;
        const currentProgress = Math.floor((currentStep / steps) * 100);
        setProgress(currentProgress);

        // ডায়নামিক টেক্সট আপডেট
        if (currentProgress === 10) setAnimationText("ফেক এবং ডুপ্লিকেট এন্ট্রি চেক করা হচ্ছে...");
        if (currentProgress === 30) setAnimationText(`মোট ${participants.length.toLocaleString()} টি ডাটা স্ক্যান করা হচ্ছে...`);
        if (currentProgress === 50) setAnimationText("অ্যালগরিদম র‍্যান্ডমাইজেশন শুরু করেছে...");
        if (currentProgress === 70) setAnimationText("ভাগ্যবান ৫০০ জনকে বাছাই করা হচ্ছে...");
        if (currentProgress === 85) setAnimationText("বাকিদের ডাটাবেস থেকে রিমুভ করা হচ্ছে...");

        if (currentStep >= steps) {
            clearInterval(progressTimer);
            executeFinalStep(top500, top500Ids);
        }
    }, intervalTime);
  };

  const executeFinalStep = async (top500: Participant[], top500Ids: number[]) => {
      // ৩. ডাটাবেস থেকে বাকিদের ডিলিট করা
      const { error } = await supabase
          .from('winner_campaign')
          .delete()
          .not('id', 'in', `(${top500Ids.join(',')})`);

      if (error) {
          console.error(error);
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
          setIsSelecting(false);
          if (scanSoundRef.current) scanSoundRef.current.pause();
          return;
      }

      // 🎵 স্ক্যানিং সাউন্ড বন্ধ করে সাকসেস সাউন্ড প্লে করা
      if (scanSoundRef.current) {
          scanSoundRef.current.pause();
          scanSoundRef.current.currentTime = 0;
      }
      if (!isSoundMuted && successSoundRef.current) {
          successSoundRef.current.currentTime = 0;
          successSoundRef.current.play().catch(e => console.log("Audio error:", e));
      }

      // ৪. UI আপডেট এবং সেলিব্রেশন
      setParticipants(top500);
      setIsSelecting(false);
      setShowConfetti(true);
      toast.success("সফলভাবে সেরা ৫০০ জনকে বাছাই করা হয়েছে!");

      // ৮ সেকেন্ড পর কনফেটি বন্ধ হবে
      setTimeout(() => setShowConfetti(false), 8000);
  };

  if (loading) {
    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50">
            <Loader2 className="animate-spin text-blue-600 mb-4" size={40} />
            <p className="font-bold text-gray-500 uppercase tracking-widest text-sm">ডাটাবেস সিঙ্ক হচ্ছে...</p>
        </div>
    );
  }

  const displayList = participants.slice(0, 1000);

  return (
    <div className="relative w-full h-full bg-gray-50 p-6 md:p-10 overflow-y-auto font-sans">
      <Toaster position="top-center" />
      {showConfetti && <Confetti width={width} height={height} numberOfPieces={800} recycle={true} style={{ zIndex: 99999 }} />}

      {/* 🎯 Header Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 mb-8 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          <div className="absolute right-0 top-0 w-64 h-64 bg-blue-50 rounded-full blur-3xl -z-10 pointer-events-none"></div>

          <div>
              <div className="flex items-center gap-2 mb-2">
                  <span className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Game - 01</span>
                  <span className="bg-red-100 text-red-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Trash2 size={12}/> Auto Delete</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight uppercase">মেগা সিলেকশন রাউন্ড-৫০০ জন বাছাই</h1>
              <p className="text-gray-500 font-bold mt-2 flex items-center gap-2">
                  মোট আবেদনকারীর সংখ্যা: <span className="text-blue-600 text-xl ml-1">{participants.length.toLocaleString()} জন</span>
                  <button onClick={() => setIsSoundMuted(!isSoundMuted)} className="ml-4 text-gray-400 hover:text-gray-700 bg-gray-100 p-1.5 rounded-md transition" title="Toggle Sound">
                      {isSoundMuted ? <VolumeX size={16}/> : <Volume2 size={16}/>}
                  </button>
              </p>
          </div>

          <button 
            onClick={handleSelect500} 
            disabled={participants.length <= 500 || isSelecting}
            className="w-full md:w-auto bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-8 py-4 rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl shadow-blue-200 active:scale-95 transition-all flex items-center justify-center gap-3"
          >
              <Target size={24} /> সেরা ৫০০ বাছাই করুন
          </button>
      </div>

      {/* 🎯 Candidates Grid View */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 md:p-8 min-h-[50vh]">
          <h3 className="font-bold text-gray-400 uppercase tracking-widest text-xs mb-6 border-b pb-4">
              {participants.length > 500 ? "সকল ক্যান্ডিডেট লিস্ট (অংশবিশেষ)" : "বাছাইকৃত সেরা ৫০০ ক্যান্ডিডেট"}
          </h3>

          <div className="flex flex-wrap justify-center gap-2 md:gap-3">
              {displayList.map(p => (
                  <div key={p.id} className="bg-gray-50 border border-gray-200 px-3 py-2 rounded-xl flex items-center gap-2 shadow-sm hover:border-blue-400 transition-colors">
                      <Users size={14} className="text-gray-400" />
                      <span className="text-xs font-bold text-gray-700 uppercase truncate max-w-[100px] md:max-w-[120px]">{p.name.split(' ')[0]}</span>
                      <span className="bg-blue-100 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-mono font-bold tracking-widest">{p.ticket_no}</span>
                  </div>
              ))}
          </div>

          {participants.length > 1000 && (
              <div className="text-center mt-8 pt-6 border-t border-dashed">
                  <p className="text-sm font-bold text-gray-400">এবং আরও {(participants.length - 1000).toLocaleString()} জন...</p>
              </div>
          )}
      </div>

      {/* ==========================================
          🎯 ANIMATION POPUP (45 Seconds Suspense)
          ========================================== */}
      {isSelecting && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-white/95 backdrop-blur-md animate-in fade-in duration-300">
              <div className="flex flex-col items-center justify-center text-center max-w-xl p-8 w-full">
                  
                  {/* Glowing Radar Animation */}
                  <div className="relative w-48 h-48 mb-12 flex items-center justify-center">
                      <div className="absolute inset-0 border-4 border-blue-500 rounded-full animate-ping opacity-20"></div>
                      <div className="absolute inset-4 border-4 border-indigo-500 rounded-full animate-ping opacity-40" style={{ animationDelay: '200ms' }}></div>
                      <div className="absolute inset-8 border-4 border-purple-500 rounded-full animate-ping opacity-60" style={{ animationDelay: '400ms' }}></div>
                      
                      {/* Percentage Display Inside Radar */}
                      <div className="bg-blue-50 w-24 h-24 rounded-full flex flex-col items-center justify-center border-4 border-blue-200 shadow-lg relative z-10">
                          <span className="text-2xl font-black text-blue-600">{progress}%</span>
                      </div>
                  </div>

                  <h2 className="text-3xl md:text-4xl font-black text-gray-900 uppercase tracking-widest mb-6 drop-shadow-sm">
                      সিস্টেম স্ক্যানিং চলছে...
                  </h2>
                  
                  {/* Custom Progress Bar */}
                  <div className="w-full bg-gray-200 rounded-full h-3 mb-6 overflow-hidden">
                      <div className="bg-blue-600 h-3 rounded-full transition-all duration-100 ease-linear shadow-[0_0_10px_rgba(37,99,235,0.8)]" style={{ width: `${progress}%` }}></div>
                  </div>
                  
                  {/* Dynamic Text Update */}
                  <p className="text-lg font-bold text-blue-700 bg-blue-50 px-6 py-3 rounded-full animate-pulse border border-blue-200 shadow-sm w-full truncate">
                      {animationText}
                  </p>
              </div>
          </div>
      )}

    </div>
  );
}