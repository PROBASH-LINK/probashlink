// ফাইল পাথ: src/app/draw/game-13/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, ShieldAlert, XOctagon, Skull, ShieldCheck, HelpCircle } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

export default function Game13Page() {
  const[loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<Participant[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);

  // Game States
  const [deathPlayerId, setDeathPlayerId] = useState<number | null>(null);
  const[flippedCards, setFlippedCards] = useState<number[]>([]);
  const [eliminatedPlayer, setEliminatedPlayer] = useState<Participant | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Sound States
  const flipSoundRef = useRef<HTMLAudioElement | null>(null);
  const safeSoundRef = useRef<HTMLAudioElement | null>(null);
  const deathSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    flipSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/116/116-preview.mp3"); // Card Flip
    safeSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); // Safe Chime
    deathSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); // Explosion/Shatter
    
    if(flipSoundRef.current) flipSoundRef.current.volume = 0.8;
    if(safeSoundRef.current) safeSoundRef.current.volume = 0.5;
    if(deathSoundRef.current) deathSoundRef.current.volume = 0.8;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ৪ জনকে আনা হচ্ছে (আগের রাউন্ড থেকে ৪ জন টিকে আছে ধরে)
        const shuffled = [...data].slice(0, 4).sort(() => 0.5 - Math.random());
        setPlayers(shuffled);
        setTotalPlayers(shuffled.length);

        // 🎯 মাত্র ১ জনকে "Death Card" এর জন্য টার্গেট করা হচ্ছে
        const targetIndex = Math.floor(Math.random() * shuffled.length);
        setDeathPlayerId(shuffled[targetIndex].id);
    }
    setLoading(false);
  };

  // ==========================================
  // 🃏 THE DEATH CARD FLIP LOGIC
  // ==========================================
  const handleFlipCard = (player: Participant) => {
      if (flippedCards.includes(player.id) || isProcessing || eliminatedPlayer) return;

      setIsProcessing(true);

      // 🎵 প্লে ফ্লিপ সাউন্ড
      if (flipSoundRef.current) {
          flipSoundRef.current.currentTime = 0;
          flipSoundRef.current.play().catch(e => console.log(e));
      }

      // কার্ডটি ফ্লিপ করা হলো
      setFlippedCards(prev => [...prev, player.id]);

      // ⏳ ১ সেকেন্ড সাসপেন্সের পর ফলাফল
      setTimeout(() => {
          if (player.id === deathPlayerId) {
              // 💀 ডেথ কার্ড! (এলিমিনেটেড)
              if (deathSoundRef.current) {
                  deathSoundRef.current.currentTime = 0;
                  deathSoundRef.current.play().catch(e => console.log(e));
              }
              // ১ সেকেন্ড পর পপ-আপ আসবে
              setTimeout(() => {
                  setEliminatedPlayer(player);
                  setIsProcessing(false);
              }, 1000);

          } else {
              // ✅ সেফ কার্ড! (বেঁচে গেল)
              if (safeSoundRef.current) {
                  safeSoundRef.current.currentTime = 0;
                  safeSoundRef.current.play().catch(e => console.log(e));
              }
              toast.success(`${player.name} নিরাপদ (Safe)!`);
              setIsProcessing(false);
          }
      }, 1000);
  };
  
  const confirmElimination = async () => {
      if (!eliminatedPlayer) return; 
      
      const { error } = await supabase.from('winner_campaign').delete().eq('id', eliminatedPlayer.id);

      if (!error) {
          toast.success(`${eliminatedPlayer.name} সফলভাবে বাদ পড়েছে!`);
          setPlayers(prev => prev.filter(p => p.id !== eliminatedPlayer.id));
          setTotalPlayers(prev => prev - 1);
          setEliminatedPlayer(null);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-[#0B1120]"><Loader2 className="animate-spin text-purple-500 mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-[#0B1120] p-6 md:p-8 font-sans overflow-hidden text-white">
      <Toaster position="top-center" />

      {/* 🎯 Header Section (Dark Theme) */}
      <div className="bg-slate-900/80 rounded-3xl shadow-2xl border border-slate-700 p-8 mb-12 flex justify-between items-center relative z-10 backdrop-blur-sm">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-purple-500/20 text-purple-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-purple-500/30">Game - 13</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-white uppercase flex items-center gap-3 tracking-widest drop-shadow-[0_0_15px_rgba(168,85,247,0.5)]">
            <Skull size={36} className="text-purple-500 animate-pulse"/> 
            দ্য ডেথ কার্ড
          </h1>
          <p className="text-gray-400 font-bold mt-2">টিকে আছেন: <span className="text-purple-400 text-xl mx-1">{totalPlayers} জন</span></p>
        </div>
        
        <div className="text-center bg-black/50 px-8 py-4 rounded-2xl border border-slate-800 shadow-inner">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">লুকানো ডেথ কার্ড</p>
            <p className="text-3xl font-black text-red-500">১ <span className="text-sm text-gray-600">টি</span></p>
        </div>
      </div>
      
      {/* ========================================================
          🃏 THE CARD GRID (4 Players)
          ======================================================== */}
      <div className="w-full flex items-center justify-center relative pb-20">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 md:gap-8 w-full max-w-5xl mx-auto p-4">
              {players.map((player) => {
                  const isFlipped = flippedCards.includes(player.id);
                  const isDeathCard = player.id === deathPlayerId;

                  return (
                    <div 
                        key={player.id} 
                        onClick={() => handleFlipCard(player)}
                        className={`relative aspect-[3/4] rounded-3xl transition-transform duration-[1000ms] preserve-3d cursor-pointer 
                        ${isFlipped ? 'rotate-y-180 pointer-events-none scale-105' : 'hover:scale-105 hover:shadow-[0_0_30px_rgba(168,85,247,0.4)]'}`}
                    >
                        {/* 🎯 Card Front (Unflipped state) */}
                        <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 rounded-3xl border-4 border-slate-600 backface-hidden flex flex-col items-center justify-center p-6 text-center shadow-2xl">
                            <HelpCircle size={40} className="text-purple-500/50 mb-4 animate-pulse" />
                            <h3 className="text-lg md:text-xl font-black text-white uppercase">{player.name.split(' ')[0]}</h3>
                            <span className="text-[10px] text-gray-400 font-mono mt-2 bg-black/40 px-3 py-1 rounded-lg border border-gray-700">{player.ticket_no}</span>
                            <p className="absolute bottom-4 text-[9px] text-purple-400 font-black tracking-widest uppercase">Click to Reveal</p>
                        </div>

                        {/* 🎯 Card Back (Flipped state) */}
                        <div className={`absolute inset-0 w-full h-full rounded-3xl border-4 rotate-y-180 backface-hidden flex flex-col items-center justify-center p-6 text-center shadow-2xl transition-colors duration-500
                            ${isDeathCard ? 'bg-gradient-to-b from-red-900 to-black border-red-600 shadow-[0_0_50px_rgba(220,38,38,0.8)]' : 'bg-gradient-to-b from-green-600 to-green-900 border-green-400 shadow-[0_0_50px_rgba(34,197,94,0.6)]'}`}
                        >
                            {isDeathCard ? (
                                <>
                                    <Skull size={60} className="text-white mb-4 animate-bounce" />
                                    <h3 className="text-2xl font-black text-white uppercase tracking-widest">ELIMINATED</h3>
                                    <p className="text-red-300 text-xs font-bold mt-2">Death Card</p>
                                </>
                            ) : (
                                <>
                                    <ShieldCheck size={60} className="text-white mb-4" />
                                    <h3 className="text-2xl font-black text-white uppercase tracking-widest">SAFE</h3>
                                    <p className="text-green-200 text-xs font-bold mt-2">Survived</p>
                                </>
                            )}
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
                  
                  <Skull size={80} className="text-red-500 mb-6 animate-pulse drop-shadow-[0_0_20px_rgba(220,38,38,0.8)]" />
                  
                  <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-widest drop-shadow-md mb-2">
                      ডেথ কার্ড!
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
                      পরবর্তী রাউন্ড
                  </button>
              </div>
          </div>
      )}
    </div>
  );
}