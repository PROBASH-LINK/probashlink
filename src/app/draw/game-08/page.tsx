// ফাইল পাথ: src/app/draw/game-09/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Target, Crosshair, Skull, User, XOctagon } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
  isEliminated?: boolean;
}

export default function Game09Page() {
  const[loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<Participant[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const[shotCount, setShotCount] = useState(0);

  // Game States
  const [isScanning, setIsScanning] = useState(false);
  const [scanningIndex, setScanningIndex] = useState<number | null>(null);
  const [eliminatedPlayer, setEliminatedPlayer] = useState<Participant | null>(null);

  // Sound States
  const scanSoundRef = useRef<HTMLAudioElement | null>(null);
  const gunshotSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    scanSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2861/2861-preview.mp3"); // Fast Radar/Scanning Sound
    gunshotSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/1660/1660-preview.mp3"); // Gunshot / Shatter Sound
    
    if(scanSoundRef.current) scanSoundRef.current.volume = 0.5;
    if(gunshotSoundRef.current) gunshotSoundRef.current.volume = 1.0;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ২৫ জনকে আনা হচ্ছে (আগের রাউন্ড থেকে ২৫ জন টিকে আছে ধরে)
        const shuffled = [...data].slice(0, 25).sort(() => 0.5 - Math.random());
        setPlayers(shuffled.map(p => ({ ...p, isEliminated: false })));
        setTotalPlayers(shuffled.length);
    }
    setLoading(false);
  };

  // ==========================================
  // 🎯 SNIPER SHOOTOUT LOGIC
  // ==========================================
  const handleLockTarget = () => {
      const activePlayers = players.filter(p => !p.isEliminated);
      if (activePlayers.length === 0 || shotCount >= 5) {
          toast.error("৫টি শ্যুট সম্পন্ন হয়েছে! এই রাউন্ড শেষ।");
          return;
      }

      setIsScanning(true);

      // 🎵 প্লে স্ক্যানিং সাউন্ড
      if (scanSoundRef.current) {
          scanSoundRef.current.currentTime = 0;
          scanSoundRef.current.loop = true;
          scanSoundRef.current.play().catch(e => console.log(e));
      }

      // ১. র‍্যান্ডম টার্গেট সিলেক্ট করা
      const randomTargetIndex = Math.floor(Math.random() * activePlayers.length);
      const targetPlayer = activePlayers[randomTargetIndex];

      // ২. স্ক্যানিং অ্যানিমেশন (লাল ডট ঘুরতে থাকবে)
      let ticks = 0;
      const scanInterval = setInterval(() => {
          const randomIndex = Math.floor(Math.random() * players.length);
          // শুধু যারা বেঁচে আছে তাদের ওপর দিয়ে স্ক্যানার যাবে
          if (!players[randomIndex].isEliminated) {
              setScanningIndex(randomIndex);
          }
          ticks++;

          // ৪ সেকেন্ড পর স্ক্যানিং থামবে এবং শ্যুট হবে
          if (ticks > 40) {
              clearInterval(scanInterval);
              
              // 🎯 শ্যুট করা হচ্ছে
              setScanningIndex(players.findIndex(p => p.id === targetPlayer.id));
              
              setTimeout(() => {
                  executeShot(targetPlayer);
              }, 500); // .5 sec suspense delay
          }
      }, 100); // Very fast scanning
  };

  const executeShot = async (targetPlayer: Participant) => {
      // 🎵 সাউন্ড পরিবর্তন (গুলি করা)
      if (scanSoundRef.current) scanSoundRef.current.pause();
      if (gunshotSoundRef.current) {
          gunshotSoundRef.current.currentTime = 0;
          gunshotSoundRef.current.play().catch(e => console.log(e));
      }

      setIsScanning(false);
      setEliminatedPlayer(targetPlayer);

      // 🎯 ডাটাবেস থেকে ডিলিট করা
      const { error } = await supabase.from('winner_campaign').delete().eq('id', targetPlayer.id);

      if (!error) {
          toast.success(`${targetPlayer.name} সফলভাবে এলিমিনেট হয়েছে!`);
          setPlayers(prev => prev.map(p => p.id === targetPlayer.id ? { ...p, isEliminated: true } : p));
          setTotalPlayers(prev => prev - 1);
          setShotCount(prev => prev + 1);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-red-600 mb-4" size={40} /></div>;

  return (
    <div className={`relative w-full h-full bg-gray-50 p-6 md:p-8 font-sans overflow-hidden transition-colors duration-300 ${isScanning ? 'bg-red-50/50' : ''}`}>
      <Toaster position="top-center" />

      {/* 🎯 Header Section (Light Theme) */}
      <div className={`bg-white rounded-3xl shadow-sm border p-8 mb-12 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden transition-all duration-300 ${isScanning ? 'border-red-400 shadow-red-100 ring-4 ring-red-500/10' : 'border-gray-200'}`}>
          
          <div className={`absolute right-0 top-0 w-64 h-64 rounded-full blur-3xl -z-10 pointer-events-none transition-colors duration-500 ${isScanning ? 'bg-red-100' : 'bg-blue-50'}`}></div>

          <div>
              <div className="flex items-center gap-2 mb-2">
                  <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-red-200">Game - 09</span>
              </div>
              <h1 className={`text-3xl md:text-4xl font-black uppercase flex items-center gap-3 tracking-widest transition-colors ${isScanning ? 'text-red-600' : 'text-gray-900'}`}>
                  <Target size={36} className={`${isScanning ? 'animate-pulse text-red-500' : 'text-blue-600'}`}/> 
                  স্নাইপার শ্যুটআউট-২০ জন টিকে থাকবে
              </h1>
              <p className="text-gray-500 font-bold mt-2">টিকে আছেন: <span className="text-red-600 text-xl mx-1">{totalPlayers} জন</span> (৫ জনকে শ্যুট করা হবে)</p>
          </div>
          
          <div className="text-center bg-gray-50 px-8 py-4 rounded-2xl border border-gray-200 shadow-inner">
              <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">শ্যুট বাকি আছে</p>
              <p className="text-3xl font-black text-red-600">{5 - shotCount} <span className="text-sm text-gray-400">/ 5</span></p>
          </div>
      </div>
      
      {/* ========================================================
          🎯 THE SNIPER GRID (25 Players - Light Theme)
          ======================================================== */}
      <div className="w-full flex items-center justify-center relative pb-24">
          <div className="grid grid-cols-4 md:grid-cols-5 lg:grid-cols-5 gap-4 md:gap-6 w-full max-w-5xl mx-auto p-4">
              {players.map((player, i) => {
                  const isTargeted = scanningIndex === i;
                  const isDead = player.isEliminated;

                  return (
                    <div 
                        key={player.id} 
                        className={`relative aspect-video rounded-2xl flex flex-col items-center justify-center p-4 transition-all duration-300 transform border-2
                        ${isDead 
                            ? 'bg-red-50 border-red-200 opacity-40 scale-95 grayscale pointer-events-none' 
                            : isTargeted 
                                ? 'bg-red-600 border-red-400 shadow-[0_0_30px_rgba(220,38,38,0.5)] scale-110 z-20 text-white' 
                                : 'bg-white border-gray-200 shadow-sm hover:border-blue-400 hover:shadow-md'}`}
                    >
                        {/* 🎯 Crosshair Overlay (When Scanning) */}
                        {isTargeted && !isDead && (
                            <div className="absolute inset-0 flex items-center justify-center animate-spin-slow opacity-60">
                                <Crosshair size={120} className="text-white" strokeWidth={1} />
                            </div>
                        )}

                        {/* Icon */}
                        {isDead ? (
                            <Skull size={32} className="text-red-400 mb-2 drop-shadow-sm" />
                        ) : (
                            <User size={32} className={`mb-2 ${isTargeted ? 'text-white' : 'text-blue-500 opacity-80'}`} />
                        )}
                        
                        <h3 className={`text-sm md:text-base font-black uppercase text-center truncate w-full ${isDead ? 'text-red-500 line-through' : isTargeted ? 'text-white drop-shadow-sm' : 'text-gray-800'}`}>
                            {player.name.split(' ')[0]}
                        </h3>
                        <span className={`absolute bottom-2 text-[9px] font-mono font-bold tracking-widest px-2 py-0.5 rounded ${isDead ? 'bg-red-100 text-red-500' : isTargeted ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>
                            {player.ticket_no}
                        </span>
                    </div>
                  )
              })}
          </div>
      </div>

      {/* 🎯 Control Action Button (Bottom Centered) */}
      <div className="fixed bottom-10 left-1/2 -translate-x-1/2 z-40 w-full max-w-xs px-4">
          <button 
            onClick={handleLockTarget} 
            disabled={isScanning || shotCount >= 5 || totalPlayers === 0}
            className="w-full bg-red-600 hover:bg-red-700 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed disabled:border-gray-300 text-white py-5 rounded-2xl font-black text-xl uppercase tracking-widest shadow-xl shadow-red-600/30 active:scale-95 transition-all flex items-center justify-center gap-3 border-4 border-red-400"
          >
              <Target size={24} className={isScanning ? "animate-pulse" : ""} /> 
              {isScanning ? "LOCKING..." : "SHOOT"}
          </button>
      </div>

      {/* ========================================================
          🚨 ELIMINATION POPUP (The Kill Confirm - Light Theme)
          ======================================================== */}
      {eliminatedPlayer && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in zoom-in-95 px-4">
              <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border-4 border-red-500 flex flex-col items-center text-center">
                  
                  {/* Header */}
                  <div className="bg-red-50 w-full py-10 flex flex-col items-center border-b border-red-100">
                      <Skull size={70} className="text-red-500 mb-6 animate-bounce drop-shadow-sm" />
                      <h2 className="text-3xl font-black text-red-600 uppercase tracking-widest drop-shadow-sm mb-2">
                          টার্গেট এলিমিনেটেড!
                      </h2>
                      <p className="text-xs font-bold text-red-400 uppercase tracking-widest">১ জন ক্যান্ডিডেট বাদ পড়েছেন</p>
                  </div>
                  
                  {/* Body */}
                  <div className="p-8 w-full bg-white">
                      <div className="bg-gray-50 border border-gray-200 p-6 rounded-2xl w-full flex flex-col items-center justify-center mb-8 shadow-inner">
                          <XOctagon size={32} className="text-red-500 mb-3" />
                          <span className="font-black text-gray-800 text-2xl uppercase block mb-2">{eliminatedPlayer.name}</span>
                          <span className="text-sm font-mono font-bold text-gray-500 bg-gray-200 px-4 py-1.5 rounded-lg">{eliminatedPlayer.ticket_no}</span>
                      </div>

                      <button 
                          onClick={() => setEliminatedPlayer(null)} 
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          পরবর্তী টার্গেট
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}