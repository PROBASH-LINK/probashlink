// ফাইল পাথ: src/app/draw/game-15/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Trophy, Volume2, VolumeX, Star, PhoneCall, Crown, Sparkles } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";
import { useRouter } from "next/navigation";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
  has_license: string;
}

export default function GrandFinalePage() {
  const router = useRouter();
  const { width, height } = useWindowSize();
  const [loading, setLoading] = useState(true);
  const [finalists, setFinalists] = useState<Participant[]>([]);
  
  // Game States
  const [isSpinning, setIsSpinning] = useState(false);
  const [finalAngle, setFinalAngle] = useState(0);
  const [winner, setWinner] = useState<Participant | null>(null);
  const [retryMessage, setRetryMessage] = useState(false);

  // Sound States
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const spinSoundRef = useRef<HTMLAudioElement | null>(null);
  const winFanfareRef = useRef<HTMLAudioElement | null>(null); // 🎺 Grand Victory Sound
  const retrySoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড সেটআপ (Super Premium Sounds)
    spinSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3");
    winFanfareRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/1435/1435-preview.mp3"); // Audience Cheer + Win
    retrySoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/1103/1103-preview.mp3");
    
    if(spinSoundRef.current) spinSoundRef.current.volume = 0.5;
    if(winFanfareRef.current) winFanfareRef.current.volume = 1.0; // ফুল ভলিউম উইনারের জন্য
    if(retrySoundRef.current) retrySoundRef.current.volume = 0.5;

    fetchFinalists();
  },[]);

  const fetchFinalists = async () => {
    setLoading(true);
    // ডাটাবেসে টিকে থাকা শেষ ২ জনকে আনা হচ্ছে
    const { data } = await supabase.from('winner_campaign').select('*').limit(2);
    if (data && data.length >= 2) {
        setFinalists(data);
    } else {
        toast.error("ডাটাবেসে ২ জন ক্যান্ডিডেট নেই!");
    }
    setLoading(false);
  };

  // 🎯 ১২টি স্লট তৈরি করা হচ্ছে (২টি প্লেয়ার মুখোমুখি + ১০টি ট্রাই এগেইন)
  const wheelSlots =[
    { type: "PLAYER", data: finalists[0], label: finalists[0]?.name.split(' ')[0] || "ফাইনালিস্ট ১" },
    { type: "RETRY", label: "আবার স্পিন করুন" },
    { type: "RETRY", label: "ফাঁকা" },
    { type: "RETRY", label: "মিস হয়েছে" },
    { type: "RETRY", label: "আবার চেষ্টা করুন" },
    { type: "RETRY", label: "ফাঁকা" },
    { type: "PLAYER", data: finalists[1], label: finalists[1]?.name.split(' ')[0] || "ফাইনালিস্ট ২" },
    { type: "RETRY", label: "আবার স্পিন করুন" },
    { type: "RETRY", label: "ফাঁকা" },
    { type: "RETRY", label: "মিস হয়েছে" },
    { type: "RETRY", label: "আবার চেষ্টা করুন" },
    { type: "RETRY", label: "ফাঁকা" },
  ];

  const handleSpin = () => {
    if (isSpinning || winner || finalists.length < 2) return;
    setIsSpinning(true);
    setRetryMessage(false);

    if (!isSoundMuted && spinSoundRef.current) {
        spinSoundRef.current.currentTime = 0;
        spinSoundRef.current.loop = true;
        spinSoundRef.current.play().catch(e => {});
    }

    // র‍্যান্ডমলি একটি স্লট টার্গেট করা
    const targetIndex = Math.floor(Math.random() * wheelSlots.length);
    const targetSlot = wheelSlots[targetIndex];

    const anglePerSlice = 360 / wheelSlots.length;
    const targetCenterAngle = (targetIndex * anglePerSlice) + (anglePerSlice / 2);
    
    const currentRotations = Math.floor(finalAngle / 360);
    const randomSpins = 8 + Math.floor(Math.random() * 5); // ৮-১২ বার ঘুরবে (সাসপেন্সের জন্য)
    const newAngle = (currentRotations + randomSpins) * 360 - targetCenterAngle;
    
    setFinalAngle(newAngle);

    // ৮.৫ সেকেন্ড পর ফলাফল (চাকা থামার পর)
    setTimeout(() => {
        setIsSpinning(false);
        if (spinSoundRef.current) spinSoundRef.current.pause();

        if (targetSlot.type === "PLAYER" && targetSlot.data) {
            // 🏆 উইনার পাওয়া গেছে!
            if (!isSoundMuted && winFanfareRef.current) {
                winFanfareRef.current.currentTime = 0;
                winFanfareRef.current.play();
            }
            // ১ সেকেন্ড ডিলে করে পপআপ আসবে (চমক দেওয়ার জন্য)
            setTimeout(() => {
                setWinner(targetSlot.data);
            }, 500);

        } else {
            // 🔄 আবার চেষ্টা করুন
            setRetryMessage(true);
            if (!isSoundMuted && retrySoundRef.current) {
                retrySoundRef.current.currentTime = 0;
                retrySoundRef.current.play();
            }
        }
    }, 8500); // 8.5 sec spin duration
  };

  if (loading) return <div className="h-screen flex flex-col items-center justify-center bg-slate-900"><Loader2 className="animate-spin text-amber-500 mb-4" size={50}/><p className="text-white font-bold tracking-widest uppercase">ফাইনাল রাউন্ড লোড হচ্ছে...</p></div>;

  const anglePerSlice = 360 / wheelSlots.length;

  return (
    <div className="relative w-full h-full min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 md:p-10 font-sans overflow-hidden">
      <Toaster position="top-center" />
      
      {/* 🏆 WINNER CONFETTI */}
      {winner && <Confetti width={width} height={height} numberOfPieces={1000} gravity={0.15} recycle={true} style={{ zIndex: 10000 }} />}

      {/* 🎯 Background Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-amber-600/10 rounded-full blur-[150px] -z-10 pointer-events-none"></div>

      {/* 🎯 Header Area */}
      <div className="text-center mb-8 z-10 animate-in slide-in-from-top-10 duration-700">
          <div className="inline-flex items-center gap-2 px-6 py-2 rounded-full bg-gradient-to-r from-amber-500 to-yellow-600 text-black font-black text-sm uppercase tracking-widest mb-6 shadow-[0_0_20px_rgba(251,191,36,0.5)]">
              <Crown size={20}/> The Grand Finale
          </div>
          <h1 className="text-5xl md:text-7xl font-black text-white uppercase tracking-tight drop-shadow-2xl">
              সৌদি আরবের <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-400">ফ্রি ভিসা</span>
          </h1>
          <p className="text-slate-400 text-xl font-bold mt-4 tracking-widest uppercase">চ্যাম্পিয়ন কে হবেন? স্পিন করে দেখুন!</p>
      </div>

      {/* ========================================================
          🎰 THE GRAND FINALE WHEEL (Perfect SVG)
          ======================================================== */}
      <div className="relative w-[350px] h-[350px] md:w-[550px] md:h-[550px] rounded-full shadow-[0_0_100px_rgba(251,191,36,0.2)] bg-slate-900 border-[12px] border-slate-800 z-10 transition-transform hover:scale-[1.02]">
        
        {/* Rotating SVG Wheel */}
        <svg 
            viewBox="0 0 1000 1000" 
            className="w-full h-full rounded-full overflow-hidden"
            style={{ 
                transform: `rotate(${finalAngle}deg)`, 
                transition: 'transform 8.5s cubic-bezier(0.1, 0.8, 0.15, 1)' // Super smooth stop
            }}
        >
            {wheelSlots.map((slot, i) => {
                const startAngle = i * anglePerSlice;
                const endAngle = (i + 1) * anglePerSlice;
                const largeArcFlag = anglePerSlice > 180 ? 1 : 0;
                const x1 = 500 + 500 * Math.cos(Math.PI * startAngle / 180);
                const y1 = 500 + 500 * Math.sin(Math.PI * startAngle / 180);
                const x2 = 500 + 500 * Math.cos(Math.PI * endAngle / 180);
                const y2 = 500 + 500 * Math.sin(Math.PI * endAngle / 180);
                const midAngle = startAngle + anglePerSlice / 2;
                
                // 🎨 প্লেয়ারদের জন্য গোল্ডেন কালার, রিট্রাই এর জন্য ডার্ক কালার
                const isPlayer = slot.type === "PLAYER";
                const bgColor = isPlayer ? (i === 0 ? "#eab308" : "#3b82f6") : (i % 2 === 0 ? "#1e293b" : "#0f172a");
                const textColor = isPlayer ? "#ffffff" : "#64748b";
                const fontSize = isPlayer ? "34" : "24";

                return (
                    <g key={i}>
                        <path d={`M 500 500 L ${x1} ${y1} A 500 500 0 ${largeArcFlag} 1 ${x2} ${y2} Z`} fill={bgColor} stroke="#334155" strokeWidth="2" />
                        <text
                            x="500" y="500"
                            fill={textColor}
                            fontSize={fontSize}
                            fontWeight={isPlayer ? "900" : "700"}
                            textAnchor="end"
                            dominantBaseline="middle"
                            style={{ fontFamily: "Arial, sans-serif", letterSpacing: isPlayer ? "2px" : "1px" }}
                            transform={`rotate(${midAngle}, 500, 500) translate(460, 0)`}
                        >
                            {slot.label}
                        </text>
                    </g>
                );
            })}
        </svg>

        {/* Center Spin Button */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
            <button 
              onClick={handleSpin} 
              disabled={isSpinning || !!winner}
              className={`w-28 h-28 md:w-36 md:h-36 rounded-full border-[10px] border-slate-900 font-black text-2xl md:text-3xl flex items-center justify-center shadow-2xl transition-all active:scale-95
              ${isSpinning ? 'bg-slate-800 text-slate-500' : 'bg-gradient-to-br from-amber-400 to-yellow-600 text-black hover:scale-110 hover:shadow-[0_0_30px_rgba(251,191,36,0.5)]'}`}
            >
              {isSpinning ? <Loader2 className="animate-spin" size={40}/> : "SPIN"}
            </button>
        </div>
        
        {/* 🎯 Red Pointer (Right Side) */}
        <div className="absolute top-1/2 right-[-25px] md:right-[-35px] -translate-y-1/2 z-30 drop-shadow-[0_0_15px_rgba(239,68,68,0.8)]">
           <svg width="50" height="50" viewBox="0 0 100 100" className="md:w-[60px] md:h-[60px]">
               <polygon points="0,50 100,0 80,50 100,100" fill="#ef4444"/>
           </svg>
        </div>
      </div>

      {/* 🎯 2 Finalists Display (Below Wheel) */}
      {!winner && (
          <div className="mt-12 flex justify-center gap-8 md:gap-16 z-10">
              {finalists.map((f, i) => (
                  <div key={f.id} className={`flex flex-col items-center p-6 w-48 md:w-64 rounded-3xl border-4 bg-slate-900/80 backdrop-blur-sm shadow-2xl transition-all duration-500 ${isSpinning ? 'opacity-50 blur-[1px]' : 'hover:scale-105'} ${i === 0 ? 'border-amber-500' : 'border-blue-500'}`}>
                      <div className={`w-16 h-16 rounded-full flex items-center justify-center text-white font-black text-2xl mb-4 shadow-lg ${i === 0 ? 'bg-amber-500' : 'bg-blue-600'}`}>
                          {i === 0 ? 'A' : 'B'}
                      </div>
                      <h3 className="font-black text-xl md:text-2xl uppercase text-white truncate w-full text-center">{f.name.split(' ')[0]}</h3>
                      <p className="text-sm font-mono font-bold text-slate-400 bg-black/40 px-3 py-1 rounded-lg mt-2">{f.ticket_no}</p>
                  </div>
              ))}
          </div>
      )}

      {/* ========================================================
          🏆 THE ULTIMATE WINNER MODAL
          ======================================================== */}
      {winner && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-xl animate-in zoom-in duration-700 p-4">
              <div className="w-full max-w-4xl bg-gradient-to-b from-yellow-500 via-amber-600 to-yellow-700 p-2 rounded-[3rem] shadow-[0_0_150px_rgba(251,191,36,0.6)]">
                  <div className="bg-slate-950 w-full rounded-[2.8rem] flex flex-col items-center text-center p-12 md:p-20 relative overflow-hidden">
                      
                      {/* Background Celebration Elements */}
                      <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-20 pointer-events-none"></div>
                      <div className="absolute -top-20 -left-20 w-64 h-64 bg-amber-500/30 rounded-full blur-[100px]"></div>
                      <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-blue-600/30 rounded-full blur-[100px]"></div>

                      <Trophy size={120} className="text-amber-400 mb-6 animate-bounce drop-shadow-[0_0_30px_rgba(251,191,36,0.8)]" />
                      
                      <div className="inline-flex items-center gap-2 bg-amber-500/20 border border-amber-500/50 text-amber-300 px-6 py-2 rounded-full mb-6">
                          <Sparkles size={20} /> <span className="font-black tracking-[0.2em] uppercase text-sm">মেগা চ্যাম্পিয়ন</span> <Sparkles size={20} />
                      </div>

                      <h1 className="text-5xl md:text-8xl font-black text-white uppercase tracking-tight leading-none mb-8 drop-shadow-2xl">
                          {winner.name}
                      </h1>
                      
                      <div className="bg-black/60 text-amber-400 px-10 py-4 rounded-3xl border-2 border-amber-500/30 shadow-2xl mb-10 flex items-center gap-4 transform hover:scale-105 transition">
                          <Star size={32} className="fill-amber-400"/>
                          <span className="text-4xl md:text-5xl font-mono font-black tracking-widest">{winner.ticket_no}</span>
                          <Star size={32} className="fill-amber-400"/>
                      </div>

                      <p className="text-slate-300 font-bold text-xl md:text-2xl mb-10 uppercase tracking-widest bg-slate-900/80 px-8 py-4 rounded-2xl border border-slate-800">
                          🎉 সৌদি আরবের <span className="text-amber-400">১০০% ফ্রি ভিসা</span> বিজয়ী!
                      </p>

                      {/* 📞 Call Winner Button */}
                      <a 
                          href={`tel:${winner.mobile}`}
                          className="w-full max-w-sm bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white py-5 rounded-2xl font-black text-xl uppercase tracking-widest shadow-[0_0_40px_rgba(34,197,94,0.6)] active:scale-95 transition-all flex items-center justify-center gap-3 border-2 border-white/20 relative z-50"
                      >
                          <PhoneCall size={28} className="animate-pulse" />
                          কল করুন: {winner.mobile.slice(0, 5)}***{winner.mobile.slice(-3)}
                      </a>
                      
                      <p className="text-[10px] text-slate-500 font-bold uppercase mt-8 tracking-widest">Powered by AL ISLAH INTERNATIONAL (RL-1628)</p>
                  </div>
              </div>
          </div>
      )}

      {/* 🎯 Retry Message */}
      {retryMessage && !winner && (
          <div className="absolute top-1/4 left-1/2 -translate-x-1/2 bg-red-600 text-white px-10 py-4 rounded-full font-black text-xl uppercase tracking-widest shadow-2xl animate-bounce z-50">
              আবার স্পিন করুন!
          </div>
      )}
    </div>
  );
}