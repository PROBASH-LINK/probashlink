// ফাইল পাথ: src/app/draw/game-11/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, ShieldAlert, XOctagon, Lock, Unlock, Skull, Star, Flame } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

interface Vault {
  player: Participant;
  isOpened: boolean;
  isEliminated: boolean; // True হলে Danger (বাদ), False হলে Safe
}

export default function Game11Page() {
  const[loading, setLoading] = useState(true);
  const [vaults, setVaults] = useState<Vault[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const[eliminatedCount, setEliminatedCount] = useState(0);

  // Game States
  const [isOpening, setIsOpening] = useState<number | null>(null);
  const [eliminatedPlayer, setEliminatedPlayer] = useState<Participant | null>(null);

  // Sound States
  const unlockSoundRef = useRef<HTMLAudioElement | null>(null);
  const dangerSoundRef = useRef<HTMLAudioElement | null>(null);
  const safeSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    unlockSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3"); // Creaking / Unlocking Sound
    dangerSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); // Heavy Explosion
    safeSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); // Success Chime
    
    if(unlockSoundRef.current) unlockSoundRef.current.volume = 0.5;
    if(dangerSoundRef.current) dangerSoundRef.current.volume = 0.8;
    if(safeSoundRef.current) safeSoundRef.current.volume = 0.5;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ১০ জনকে আনা হচ্ছে
        const shuffled = [...data].slice(0, 10).sort(() => 0.5 - Math.random());
        setTotalPlayers(shuffled.length);
        
        // 🧠 ১০ জনের মধ্যে ৫ জনকে আগে থেকেই "Danger (Eliminated)" হিসেবে সেট করা হচ্ছে (র‍্যান্ডমলি)
        let dangerIndices: number[] =[];
        while(dangerIndices.length < 5) {
            const r = Math.floor(Math.random() * 10);
            if(dangerIndices.indexOf(r) === -1) dangerIndices.push(r);
        }
        
        const vaultData = shuffled.map((p, i) => ({
            player: p,
            isOpened: false,
            isEliminated: dangerIndices.includes(i) // ৫টি ভল্টে বিপদ লুকানো আছে
        }));
        
        setVaults(vaultData);
    }
    setLoading(false);
  };

  // ==========================================
  // 🧳 OPEN MYSTERY VAULT LOGIC
  // ==========================================
  const handleOpenVault = (playerId: number) => {
      const targetVault = vaults.find(v => v.player.id === playerId);
      if (!targetVault || targetVault.isOpened || isOpening !== null) return;

      if (eliminatedCount >= 5 && targetVault.isEliminated) {
          toast.error("ইতিমধ্যে ৫ জন বাদ পড়েছে! আর কাউকে বাদ দেওয়া যাবে না।");
          return;
      }

      setIsOpening(playerId);

      // 🎵 প্লে আনলক সাউন্ড
      if (unlockSoundRef.current) {
          unlockSoundRef.current.currentTime = 0;
          unlockSoundRef.current.play().catch(e => console.log(e));
      }

      // ২ সেকেন্ড পর ভল্ট খুলবে
      setTimeout(() => {
          setVaults(prev => prev.map(v => v.player.id === playerId ? { ...v, isOpened: true } : v));
          
          if (targetVault.isEliminated) {
              // 🎵 ডেঞ্জার সাউন্ড (বাদ পড়লে)
              if (dangerSoundRef.current) {
                  dangerSoundRef.current.currentTime = 0;
                  dangerSoundRef.current.play().catch(e => console.log(e));
              }
              // ২ সেকেন্ড পর পপ-আপ আসবে
              setTimeout(() => {
                  setEliminatedPlayer(targetVault.player);
                  setIsOpening(null);
              }, 1500);
          } else {
              // 🎵 সেফ সাউন্ড (বেঁচে গেলে)
              if (safeSoundRef.current) {
                  safeSoundRef.current.currentTime = 0;
                  safeSoundRef.current.play().catch(e => console.log(e));
              }
              setIsOpening(null);
              toast.success(`${targetVault.player.name} নিরাপদ (Safe)!`);
          }
      }, 2000); 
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

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-orange-500 mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-gray-50 p-6 md:p-8 font-sans overflow-hidden">
      <Toaster position="top-center" />

      {/* 🎯 Header Section (Light Theme) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 mb-8 flex justify-between items-center relative z-10">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-200">Game - 11</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-gray-900 uppercase flex items-center gap-3">
            <Flame size={36} className="text-orange-500 animate-pulse"/> 
          </h1>
          <p className="text-gray-500 font-bold mt-2">টিকে আছেন: <span className="text-orange-600 text-xl mx-1">{totalPlayers} জন</span></p>
        </div>
        
        <div className="text-center bg-gray-50 px-8 py-4 rounded-2xl border border-gray-200 shadow-inner">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">বাদ যাবে আর</p>
            <p className="text-3xl font-black text-red-600">{5 - eliminatedCount} <span className="text-sm text-gray-500">/ 5</span></p>
        </div>
      </div>
      
      {/* ========================================================
          🧳 THE VAULT GRID (10 Players)
          ======================================================== */}
      <div className="w-full flex items-center justify-center relative pb-20">
          <div className="grid grid-cols-2 md:grid-cols-5 gap-6 w-full max-w-6xl mx-auto p-4">
              {vaults.map((vault) => {
                  const isActive = isOpening === vault.player.id;
                  const isDead = vault.isOpened && vault.isEliminated;
                  const isSafe = vault.isOpened && !vault.isEliminated;
                  
                  return (
                    <div 
                        key={vault.player.id} 
                        onClick={() => handleOpenVault(vault.player.id)}
                        className={`relative aspect-square rounded-2xl flex flex-col items-center justify-center p-6 transition-all duration-500 transform border-2 cursor-pointer
                        ${isDead 
                            ? 'bg-red-50 border-red-300 opacity-40 scale-95 grayscale pointer-events-none' 
                            : isSafe 
                                ? 'bg-green-50 border-green-400 shadow-[0_0_30px_rgba(74,222,128,0.4)] scale-105 pointer-events-none' 
                                : isActive 
                                    ? 'bg-orange-50 border-orange-500 shadow-[0_0_40px_rgba(249,115,22,0.6)] animate-bounce z-20' 
                                    : 'bg-white border-gray-300 shadow-lg hover:border-orange-300 hover:-translate-y-2'}`}
                    >
                        
                        {/* 🎯 The Vault Icon Logic */}
                        <div className="mb-4">
                            {isDead ? (
                                <Skull size={48} className="text-red-500 drop-shadow-md" />
                            ) : isSafe ? (
                                <Star size={48} className="text-green-500 fill-green-500 drop-shadow-md" />
                            ) : isActive ? (
                                <Unlock size={48} className="text-orange-500 animate-pulse drop-shadow-md" />
                            ) : (
                                <Lock size={48} className="text-gray-400 drop-shadow-sm" />
                            )}
                        </div>
                        
                        <h3 className={`text-sm md:text-lg font-black uppercase text-center truncate w-full ${isDead ? 'text-red-500 line-through' : isSafe ? 'text-green-700' : isActive ? 'text-orange-600' : 'text-gray-800'}`}>
                            {vault.player.name.split(' ')[0]}
                        </h3>
                        <span className={`mt-2 text-[10px] font-mono font-bold tracking-widest px-3 py-1 rounded-full ${isDead ? 'bg-red-100 text-red-500' : isSafe ? 'bg-green-100 text-green-700' : isActive ? 'bg-orange-200 text-orange-800' : 'bg-gray-100 text-gray-500'}`}>
                            {vault.player.ticket_no}
                        </span>
                    </div>
                  )
              })}
          </div>
      </div>

      {/* ========================================================
          🚨 ELIMINATION POPUP (The Fall)
          ======================================================== */}
      {eliminatedPlayer && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-in zoom-in-95 px-4">
              <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden border-4 border-red-500 flex flex-col items-center text-center">
                  
                  <div className="bg-red-50 w-full py-10 flex flex-col items-center border-b border-red-100">
                      <ShieldAlert size={70} className="text-red-500 mb-6 animate-bounce drop-shadow-sm" />
                      <h2 className="text-3xl font-black text-red-600 uppercase tracking-widest drop-shadow-sm mb-2">
                          ডেঞ্জার কার্ড!
                      </h2>
                      <p className="text-xs font-bold text-red-400 uppercase tracking-widest">১ জন ক্যান্ডিডেট বাদ পড়েছেন</p>
                  </div>
                  
                  <div className="p-8 w-full bg-white">
                      <div className="bg-gray-50 border border-gray-200 p-6 rounded-2xl w-full flex flex-col items-center justify-center mb-8 shadow-inner">
                          <XOctagon size={32} className="text-red-500 mb-3" />
                          <span className="font-black text-gray-800 text-2xl uppercase block mb-2">{eliminatedPlayer.name}</span>
                          <span className="text-sm font-mono font-bold text-gray-500 bg-gray-200 px-4 py-1.5 rounded-lg">{eliminatedPlayer.ticket_no}</span>
                      </div>

                      <button 
                          onClick={confirmElimination} 
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          পরবর্তী ভল্ট
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}