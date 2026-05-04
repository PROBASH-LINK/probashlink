// ফাইল পাথ: src/app/draw/game-14/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, ShieldAlert, XOctagon, Ticket, Mail, Star } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

interface Envelope {
  player: Participant;
  isOpened: boolean;
  isGoldenTicket: boolean; // True হলে Safe (Finalist), False হলে Eliminated
}

export default function Game14Page() {
  const { width, height } = useWindowSize();
  const [loading, setLoading] = useState(true);
  const[envelopes, setEnvelopes] = useState<Envelope[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [eliminatedCount, setEliminatedCount] = useState(0);

  // Game States
  const [isOpening, setIsOpening] = useState<number | null>(null);
  const [eliminatedPlayer, setEliminatedPlayer] = useState<Participant | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  // Sound States
  const envelopeSoundRef = useRef<HTMLAudioElement | null>(null);
  const dangerSoundRef = useRef<HTMLAudioElement | null>(null);
  const successSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    envelopeSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3"); // Paper/Creak Sound
    dangerSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); // Danger Impact
    successSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); // Win/Chime Sound
    
    if(envelopeSoundRef.current) envelopeSoundRef.current.volume = 0.6;
    if(dangerSoundRef.current) dangerSoundRef.current.volume = 0.8;
    if(successSoundRef.current) successSoundRef.current.volume = 0.5;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ৪ জনকে আনা হচ্ছে
        const shuffled = [...data].slice(0, 4).sort(() => 0.5 - Math.random());
        setTotalPlayers(shuffled.length);
        
        // 🧠 ৪ জনের মধ্যে ২ জনকে "Golden Ticket (Safe)" এবং ২ জনকে "Eliminated" করা হচ্ছে (র‍্যান্ডমলি)
        let goldenIndices: number[] =[];
        while(goldenIndices.length < 2) {
            const r = Math.floor(Math.random() * 4);
            if(goldenIndices.indexOf(r) === -1) goldenIndices.push(r);
        }
        
        const envData = shuffled.map((p, i) => ({
            player: p,
            isOpened: false,
            isGoldenTicket: goldenIndices.includes(i) // ২টিতে গোল্ডেন টিকেট আছে
        }));
        
        setEnvelopes(envData);
    }
    setLoading(false);
  };

  // ==========================================
  // 🎟️ OPEN GOLDEN TICKET ENVELOPE LOGIC
  // ==========================================
  const handleOpenEnvelope = (playerId: number) => {
      const targetEnv = envelopes.find(e => e.player.id === playerId);
      if (!targetEnv || targetEnv.isOpened || isOpening !== null) return;

      if (eliminatedCount >= 2 && !targetEnv.isGoldenTicket) {
          toast.error("ইতিমধ্যে ২ জন বাদ পড়েছে! এই রাউন্ড শেষ।");
          return;
      }

      setIsOpening(playerId);

      // 🎵 প্লে খাম খোলার সাউন্ড
      if (envelopeSoundRef.current) {
          envelopeSoundRef.current.currentTime = 0;
          envelopeSoundRef.current.play().catch(e => console.log(e));
      }

      // ১. খাম কাঁপানোর অ্যানিমেশন শুরু (১.৫ সেকেন্ড)
      setTimeout(() => {
          setEnvelopes(prev => prev.map(e => e.player.id === playerId ? { ...e, isOpened: true } : e));
          
          if (!targetEnv.isGoldenTicket) {
              // ❌ ডেথ কার্ড! (বাদ পড়লে)
              if (dangerSoundRef.current) {
                  dangerSoundRef.current.currentTime = 0;
                  dangerSoundRef.current.play().catch(e => console.log(e));
              }
              // ১.৫ সেকেন্ড পর পপ-আপ আসবে
              setTimeout(() => {
                  setEliminatedPlayer(targetEnv.player);
                  setIsOpening(null);
              }, 1500);
          } else {
              // ✅ গোল্ডেন টিকেট! (ফাইনালিস্ট)
              if (successSoundRef.current) {
                  successSoundRef.current.currentTime = 0;
                  successSoundRef.current.play().catch(e => console.log(e));
              }
              setIsOpening(null);
              setShowConfetti(true);
              toast.success(`${targetEnv.player.name} গোল্ডেন টিকেট পেয়েছে এবং ফাইনালে চলে গেছে! 🏆`, { duration: 4000 });
              
              setTimeout(() => setShowConfetti(false), 5000);
          }
      }, 1500); 
  };
  
  const confirmElimination = async () => {
      if (!eliminatedPlayer) return; 
      
      const { error } = await supabase.from('winner_campaign').delete().eq('id', eliminatedPlayer.id);

      if (!error) {
          toast.success(`${eliminatedPlayer.name} সফলভাবে বাদ পড়েছে!`);
          setTotalPlayers(prev => prev - 1);
          setEliminatedCount(prev => prev + 1);
          setEliminatedPlayer(null);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-[#0B1120]"><Loader2 className="animate-spin text-yellow-500 mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-slate-900 p-6 md:p-8 font-sans overflow-hidden text-white">
      <Toaster position="top-center" />
      {showConfetti && <Confetti width={width} height={height} numberOfPieces={500} recycle={true} style={{ zIndex: 99999 }} />}

      {/* 🎯 Header Section (Dark Theme) */}
      <div className="bg-slate-800/80 rounded-3xl shadow-2xl border border-slate-700 p-8 mb-12 flex justify-between items-center relative z-10 backdrop-blur-sm">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-yellow-500/20 text-yellow-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-yellow-500/30">Game - 14 (Semi-Final)</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-white uppercase flex items-center gap-3 tracking-widest drop-shadow-[0_0_15px_rgba(234,179,8,0.4)]">
            <Ticket size={36} className="text-yellow-500 animate-pulse"/> 
            দ্য গোল্ডেন টিকেট
          </h1>
          <p className="text-gray-400 font-bold mt-2">টিকে আছেন: <span className="text-yellow-500 text-xl mx-1">{totalPlayers} জন</span></p>
        </div>
        
        <div className="text-center bg-black/50 px-8 py-4 rounded-2xl border border-slate-700 shadow-inner">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">বাদ পড়বে</p>
            <p className="text-3xl font-black text-red-500">{2 - eliminatedCount} <span className="text-sm text-gray-600">/ 2</span></p>
        </div>
      </div>
      
      {/* ========================================================
          🎟️ THE ENVELOPE GRID (4 Players)
          ======================================================== */}
      <div className="w-full flex items-center justify-center relative pb-20">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 w-full max-w-5xl mx-auto p-4">
              {envelopes.map((env) => {
                  const isActive = isOpening === env.player.id;
                  const isDead = env.isOpened && !env.isGoldenTicket;
                  const isSafe = env.isOpened && env.isGoldenTicket;
                  
                  return (
                    <div 
                        key={env.player.id} 
                        onClick={() => handleOpenEnvelope(env.player.id)}
                        className={`relative aspect-[3/4] rounded-3xl transition-transform duration-[1000ms] preserve-3d cursor-pointer 
                        ${isDead ? 'bg-red-950/30 border-red-900/50 opacity-40 scale-95 grayscale pointer-events-none' : 
                          isSafe ? 'rotate-y-180 pointer-events-none scale-105 shadow-[0_0_50px_rgba(234,179,8,0.5)] z-20' : 
                          isActive ? 'animate-bounce scale-110 z-30 shadow-[0_0_50px_rgba(255,255,255,0.2)]' : 
                          'hover:scale-105 hover:shadow-[0_0_30px_rgba(255,255,255,0.1)]'}`}
                    >
                        {/* 🎯 Envelope Front (Unopened state) */}
                        <div className={`absolute inset-0 w-full h-full bg-gradient-to-br from-slate-700 to-slate-900 rounded-3xl border-4 border-slate-600 backface-hidden flex flex-col items-center justify-center p-6 text-center shadow-2xl transition-all ${env.isOpened ? 'hidden' : 'block'}`}>
                            <Mail size={48} className={`text-slate-400 mb-4 ${isActive ? 'animate-ping opacity-50 text-white' : ''}`} />
                            <h3 className="text-xl md:text-2xl font-black text-white uppercase">{env.player.name.split(' ')[0]}</h3>
                            <p className="absolute bottom-6 text-[10px] text-gray-400 font-black tracking-widest uppercase bg-black/40 px-4 py-2 rounded-full border border-gray-700">Click to Open</p>
                        </div>

                        {/* 🎯 Envelope Back / The Reveal (Flipped state) */}
                        <div className={`absolute inset-0 w-full h-full rounded-3xl border-4 backface-hidden flex flex-col items-center justify-center p-6 text-center shadow-2xl transition-colors duration-500
                            ${isDead ? 'bg-gradient-to-b from-red-900 to-black border-red-600 rotate-0' : 
                              isSafe ? 'bg-gradient-to-b from-yellow-600 to-amber-900 border-yellow-400 rotate-y-180' : 'hidden'}`}
                        >
                            {isDead ? (
                                <>
                                    <XOctagon size={60} className="text-red-500 mb-4 drop-shadow-[0_0_10px_rgba(220,38,38,0.8)]" />
                                    <h3 className="text-2xl font-black text-white uppercase tracking-widest">ELIMINATED</h3>
                                </>
                            ) : isSafe ? (
                                <>
                                    <Star size={60} className="text-white fill-yellow-300 mb-4 drop-shadow-[0_0_20px_rgba(253,224,71,0.8)] animate-pulse" />
                                    <h3 className="text-2xl font-black text-white uppercase tracking-widest drop-shadow-md">GOLDEN TICKET</h3>
                                    <p className="text-yellow-200 text-xs font-bold mt-2 tracking-widest uppercase">To Grand Finale</p>
                                    <div className="absolute bottom-0 left-0 w-full bg-black/40 p-4 border-t border-yellow-500/30">
                                        <p className="font-black text-white text-lg uppercase">{env.player.name.split(' ')[0]}</p>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </div>
                  )
              })}
          </div>
      </div>

      {/* ========================================================
          🚨 ELIMINATION POPUP (The Kill Confirm)
          ======================================================== */}
      {eliminatedPlayer && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-red-950/90 backdrop-blur-md animate-in zoom-in-95 px-4">
              <div className="bg-black w-full max-w-lg rounded-3xl shadow-[0_0_150px_rgba(220,38,38,0.8)] overflow-hidden border-4 border-red-600 flex flex-col items-center text-center p-10">
                  
                  <ShieldAlert size={80} className="text-red-500 mb-6 animate-pulse drop-shadow-[0_0_20px_rgba(220,38,38,0.8)]" />
                  
                  <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-widest drop-shadow-md mb-2">
                      লাল ক্রস!
                  </h2>
                  <p className="text-sm font-bold text-red-400 uppercase tracking-widest mb-8">১ জন ক্যান্ডিডেট বাদ পড়েছেন</p>
                  
                  <div className="bg-red-900/30 border border-red-500/30 p-6 rounded-2xl w-full flex items-center justify-between mb-8 shadow-inner">
                      <div className="flex items-center gap-4">
                          <XOctagon size={32} className="text-red-500" />
                          <div className="text-left">
                            <span className="font-black text-white text-xl uppercase block mb-1">{eliminatedPlayer.name}</span>
                            <span className="text-xs font-mono font-bold text-red-400 bg-red-950 px-3 py-1 rounded-lg border border-red-500/20">{eliminatedPlayer.ticket_no}</span>
                          </div>
                      </div>
                  </div>

                  <button 
                      onClick={confirmElimination} 
                      className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg shadow-red-600/30 active:scale-95 transition-transform"
                  >
                      পরবর্তী খাম খুলুন
                  </button>
              </div>
          </div>
      )}
    </div>
  );
}