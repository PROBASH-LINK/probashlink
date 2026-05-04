"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, XOctagon, Briefcase, LockOpen } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

interface Suitcase {
  id: number;
  label: string;
  members: Participant[];
  isOpen: boolean;
}

export default function Game06Page() {
  const[loading, setLoading] = useState(true);
  const[suitcases, setSuitcases] = useState<Suitcase[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [openedCount, setOpenedCount] = useState(0);

  // Game States
  const[isOpening, setIsOpening] = useState(false);
  const [eliminatedGroup, setEliminatedGroup] = useState<Suitcase | null>(null);

  // Sound States
  const openSoundRef = useRef<HTMLAudioElement | null>(null);
  const shockSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    openSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3"); 
    shockSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); 
    
    if(openSoundRef.current) openSoundRef.current.volume = 0.5;
    if(shockSoundRef.current) shockSoundRef.current.volume = 0.8;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        setTotalPlayers(data.length);
        
        // 🧠 ৭৫ জনকে ১৫টি সুটকেসে (৫ জন করে) ভাগ করা হচ্ছে
        const shuffled = [...data].slice(0, 75).sort(() => 0.5 - Math.random());
        const chunkedCases: Suitcase[] =[];
        
        for (let i = 0; i < shuffled.length; i += 5) {
            chunkedCases.push({
                id: (i / 5) + 1,
                label: `SUITCASE ${(i / 5) + 1}`,
                members: shuffled.slice(i, i + 5),
                isOpen: false
            });
        }
        
        // সুটকেসগুলোকে র্যান্ডমলি সাজানো (যাতে সিরিয়াল বোঝা না যায়)
        setSuitcases(chunkedCases.sort(() => 0.5 - Math.random()));
    }
    setLoading(false);
  };

  // ==========================================
  // 💼 OPEN SUITCASE LOGIC
  // ==========================================
  const handleOpenSuitcase = (id: number) => {
      const targetCase = suitcases.find(s => s.id === id);
      if (!targetCase || targetCase.isOpen || isOpening) return;

      if (openedCount >= 5) {
          toast.error("ইতিমধ্যে ৫টি সুটকেস খোলা হয়েছে! এই রাউন্ড শেষ।");
          return;
      }

      setIsOpening(true);

      // 🎵 প্লে আনলক সাউন্ড
      if (openSoundRef.current) {
          openSoundRef.current.currentTime = 0;
          openSoundRef.current.play().catch(e => console.log(e));
      }

      // ১. সুটকেস কাঁপানোর অ্যানিমেশন শুরু (২ সেকেন্ড)
      setSuitcases(prev => prev.map(s => s.id === id ? { ...s, isOpen: true } : s));

      setTimeout(() => {
          // 🎵 প্লে ডेंजर (শক) সাউন্ড
          if (shockSoundRef.current) {
              shockSoundRef.current.currentTime = 0;
              shockSoundRef.current.play().catch(e => console.log(e));
          }
          
          setIsOpening(false);
          setEliminatedGroup(targetCase); // 🎯 পপ-আপ ওপেন হবে
      }, 2000); 
  };
  
  const confirmElimination = async () => {
      if (!eliminatedGroup) return; 
      
      const memberIds = eliminatedGroup.members.map(m => m.id);
      const { error } = await supabase.from('winner_campaign').delete().in('id', memberIds);

      if (!error) {
          toast.success(`${eliminatedGroup.label} এর ৫ জন সফলভাবে বাদ পড়েছে!`);
          setTotalPlayers(prev => prev - eliminatedGroup.members.length);
          setOpenedCount(prev => prev + 1);
          setEliminatedGroup(null);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-blue-600 mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-gray-50 p-6 md:p-8 font-sans overflow-hidden">
      <Toaster position="top-center" />

      {/* 🎯 Header Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 mb-8 flex justify-between items-center relative z-10">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Game - 06</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-gray-900 uppercase flex items-center gap-3">
            <span className="text-4xl">💼</span> মিস্ট্রি সুটকেস-৫০ জন টিকে থাকবে
          </h1>
          <p className="text-gray-500 font-bold mt-2">টিকে আছেন: <span className="text-indigo-600 text-xl">{totalPlayers} জন</span></p>
        </div>
        
        <div className="text-center bg-gray-100 px-8 py-4 rounded-2xl border border-gray-200 shadow-inner">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-500 mb-1">বাকি আছে</p>
            <p className="text-3xl font-black text-red-600">{5 - openedCount} <span className="text-sm text-gray-400">/ 5</span></p>
        </div>
      </div>
      
      {/* ========================================================
          🎯 THE SUITCASE GRID (15 Briefcases)
          ======================================================== */}
      <div className="w-full h-[65vh] flex items-center justify-center overflow-y-auto pb-10">
          <div className="grid grid-cols-3 md:grid-cols-5 gap-6 md:gap-8 w-full max-w-5xl mx-auto p-4">
              {suitcases.map((suit) => {
                  return (
                    <div 
                        key={suit.id} 
                        onClick={() => handleOpenSuitcase(suit.id)}
                        className={`relative aspect-[4/3] rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all duration-500 transform
                        ${suit.isOpen 
                            ? 'bg-red-50 border-2 border-red-200 opacity-60 scale-95 grayscale-[30%] pointer-events-none' 
                            : isOpening 
                                ? 'bg-gradient-to-b from-slate-700 to-slate-900 border-b-8 border-slate-950 shadow-2xl hover:scale-105 pointer-events-none' 
                                : 'bg-gradient-to-b from-slate-700 to-slate-900 border-b-8 border-slate-950 shadow-xl hover:scale-105 hover:shadow-2xl hover:-translate-y-2'}`}
                    >
                        {/* 🎯 Animated Shake when clicked */}
                        <div className={`flex flex-col items-center justify-center w-full h-full relative ${isOpening && suit.isOpen ? 'animate-bounce' : ''}`}>
                            
                            {/* 🎯 ফিক্সড: সুটকেস নম্বর এবং আইকন */}
                            {suit.isOpen ? (
                                <LockOpen size={40} className="text-red-500 mb-2" />
                            ) : (
                                <div className="relative mb-6 flex flex-col items-center justify-center">
                                    <Briefcase size={56} className="text-amber-500 drop-shadow-md" />
                                    {/* 🎯 নম্বরটি এখন আইকনের ঠিক উপরে/মাঝখানে স্পষ্ট দেখা যাবে */}
                                    <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-2xl font-black text-white drop-shadow-md mt-1">
                                        {suit.id}
                                    </span>
                                </div>
                            )}
                            
                            {/* 🎯 ফিক্সড: 5 PLAYERS ব্যাজ একদম নিচে থাকবে */}
                            {!suit.isOpen && (
                                <span className="absolute bottom-3 bg-black/40 text-amber-400 text-[10px] font-bold px-4 py-1.5 rounded-full tracking-widest border border-amber-500/30">
                                    5 PLAYERS
                                </span>
                            )}
                        </div>
                    </div>
                  )
              })}
          </div>
      </div>
      
      {/* ========================================================
          🚨 ELIMINATION POPUP (Danger Zone)
          ======================================================== */}
      {eliminatedGroup && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in zoom-in-95 px-4">
              <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden border-4 border-red-600 flex flex-col">
                  
                  <div className="bg-red-600 py-6 px-8 flex flex-col items-center text-center">
                      <ShieldAlert size={60} className="text-white mb-3 animate-pulse" />
                      <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-widest drop-shadow-md">
                          সুটকেস খোলা হয়েছে!
                      </h2>
                      <div className="bg-black/20 px-6 py-2 rounded-xl mt-4 border border-white/20">
                          <span className="text-2xl font-black text-yellow-300 tracking-widest">{eliminatedGroup.label}</span>
                      </div>
                  </div>
                  
                  <div className="p-8">
                      <p className="text-sm font-bold text-red-500 uppercase tracking-widest mb-6 text-center">এই ৫ জনের প্রবাস যাত্রা আজ এখানেই শেষ হলো</p>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {eliminatedGroup.members.map((m, i) => (
                              <div key={i} className="bg-gray-50 border border-gray-200 p-4 rounded-xl flex items-center justify-between shadow-sm">
                                  <div className="flex items-center gap-3">
                                      <XOctagon size={20} className="text-red-500" />
                                      <div className="flex flex-col text-left">
                                        <span className="font-bold text-gray-800 text-sm truncate max-w-[120px]">{m.name.split(' ')[0]}</span>
                                        <span className="text-[10px] text-gray-500 font-bold mt-0.5">📱 ..{m.mobile.slice(-4)}</span>
                                      </div>
                                  </div>
                                  <span className="text-xs font-mono font-bold text-gray-400 bg-gray-200 px-2 py-1 rounded">{m.ticket_no}</span>
                              </div>
                          ))}
                      </div>

                      <button 
                          onClick={confirmElimination} 
                          className="mt-8 w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          ঠিক আছে, চালিয়ে যান
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}