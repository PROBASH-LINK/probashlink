"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, Target, Volume2, VolumeX, XOctagon, Gift } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

interface Group {
  id: number;
  name: string;
  members: Participant[];
  isFlipped: boolean; 
}

export default function Game03Page() {
  const [loading, setLoading] = useState(true);
  const[groups, setGroups] = useState<Group[]>([]);
  const[totalPlayers, setTotalPlayers] = useState(0);
  const[eliminatedCount, setEliminatedCount] = useState(0);
  const[spinsLeft, setSpinsLeft] = useState(15); // 🎯 মোট ১৫টি স্পিন/ফ্লিপ

  const[lastFlippedGroup, setLastFlippedGroup] = useState<Group | null>(null);
  const[isSoundMuted, setIsSoundMuted] = useState(false);

  const flipSoundRef = useRef<HTMLAudioElement | null>(null);
  const eliminatedSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // সাউন্ড ইনিশিয়ালাইজেশন
    flipSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/116/116-preview.mp3");
    eliminatedSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3");
    
    if (flipSoundRef.current) flipSoundRef.current.volume = 0.8;
    if (eliminatedSoundRef.current) eliminatedSoundRef.current.volume = 0.5;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data, error } = await supabase
        .from('winner_campaign')
        .select('*')
        .order('id', { ascending: false });
        
    if (error) {
        toast.error("ডাটা লোড করতে সমস্যা হয়েছে!");
        setLoading(false); return;
    }

    if (data) {
        setTotalPlayers(data.length);
        
        // 🧠 Data কে ৩০টি গ্রুপে (প্রতি গ্রুপে ১০ জন করে) ভাগ করা (৩০০ জন)
        const shuffled = [...data].slice(0, 300).sort(() => 0.5 - Math.random());
        const chunkedGroups: Group[] =[];
        
        for (let i = 0; i < shuffled.length; i += 10) {
            chunkedGroups.push({
                id: (i / 10) + 1,
                name: `GROUP ${String((i / 10) + 1).padStart(2, '0')}`,
                members: shuffled.slice(i, i + 10),
                isFlipped: false
            });
        }
        setGroups(chunkedGroups);
    }
    setLoading(false);
  };

  // ==========================================
  // 🃏 THE LUCKY CARD FLIP LOGIC
  // ==========================================
  const handleFlipCard = async (groupId: number) => {
    if (spinsLeft === 0) {
        toast.error("এই রাউন্ডের সব স্পিন শেষ!");
        return;
    }
    
    const targetGroup = groups.find(g => g.id === groupId);
    if (!targetGroup || targetGroup.isFlipped) return; 

    if (!isSoundMuted && flipSoundRef.current) {
        flipSoundRef.current.currentTime = 0;
        flipSoundRef.current.play().catch(e => console.log("Audio play error", e));
    }

    setGroups(prev => prev.map(g => g.id === groupId ? { ...g, isFlipped: true } : g));
    setLastFlippedGroup(targetGroup);

    setTimeout(() => {
        if (!isSoundMuted && eliminatedSoundRef.current) {
            eliminatedSoundRef.current.currentTime = 0;
            eliminatedSoundRef.current.play().catch(e => console.log("Audio play error", e));
        }
    }, 2000);
  };
  
  const confirmElimination = async () => {
      if (!lastFlippedGroup) return;

      const memberIds = lastFlippedGroup.members.map(m => m.id);
      
      const { error } = await supabase.from('winner_campaign').delete().in('id', memberIds);

      if (!error) {
          toast.success(`${lastFlippedGroup.name} (১০ জন) সফলভাবে বাদ পড়েছে!`);
          setLastFlippedGroup(null);
          setEliminatedCount(prev => prev + 10);
          setSpinsLeft(prev => prev - 1);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if (loading) {
    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50">
            <Loader2 className="animate-spin text-blue-600 mb-4" size={40} />
            <p className="font-bold text-gray-500 uppercase tracking-widest text-sm">লাকি কার্ডগুলো প্রস্তুত হচ্ছে...</p>
        </div>
    );
  }

  return (
    <div className={`relative w-full h-full bg-gradient-to-br from-blue-50 to-indigo-100 p-6 md:p-8 font-sans`}>
      <Toaster position="top-center" />

      {/* 🎯 Header Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 mb-8 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          
          <div className="absolute right-0 top-0 w-64 h-64 bg-indigo-50 rounded-full blur-3xl -z-10 pointer-events-none"></div>

          <div>
              <div className="flex items-center gap-2 mb-2">
                  <span className="bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Game - 03</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight uppercase flex items-center gap-3">
                  <span className="text-4xl">🃏</span> লাকি কার্ড ফ্লিপ-১৫০ জন টিকে থাকবে
              </h1>
              <p className="text-gray-500 font-bold mt-2 flex items-center gap-2">
                  টিকে আছেন: <span className="text-indigo-600 text-xl ml-1">{(totalPlayers - eliminatedCount > 0 ? totalPlayers : 300) - eliminatedCount} জন</span>
                  <button onClick={() => setIsSoundMuted(!isSoundMuted)} className="ml-4 text-gray-400 hover:text-gray-700 bg-gray-100 p-1.5 rounded-md transition" title="Toggle Sound">
                      {isSoundMuted ? <VolumeX size={16}/> : <Volume2 size={16}/>}
                  </button>
              </p>
          </div>

          <div className="text-center bg-white border border-gray-200 p-4 rounded-2xl shadow-inner">
              <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-1">বাকি আছে</p>
              <p className="text-4xl font-black text-red-600">{spinsLeft} <span className="text-lg text-gray-500">/ 15</span></p>
          </div>
      </div>

      {/* 🎯 The Card Grid (30 Cards: 300 Players / 10 = 30) */}
      <div className={`grid grid-cols-5 md:grid-cols-6 lg:grid-cols-10 gap-3 md:gap-4 transition-all duration-500`}>
          {groups.map(g => (
              <div 
                key={g.id} 
                className={`aspect-[3/4] rounded-2xl transition-transform duration-700 preserve-3d ${g.isFlipped ? 'rotate-y-180 cursor-default' : 'cursor-pointer hover:scale-105'}`}
                onClick={() => handleFlipCard(g.id)}
              >
                  {/* Card Front */}
                  <div className="absolute inset-0 w-full h-full bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl border-2 border-slate-700 backface-hidden flex items-center justify-center p-4 flex-col gap-2 shadow-2xl">
                      <Gift size={20} className="text-amber-400"/>
                      <span className="text-xs md:text-sm font-black text-white">{g.name}</span>
                  </div>

                  {/* Card Back (Eliminated) */}
                  <div className="absolute inset-0 w-full h-full bg-red-600 rounded-2xl border-2 border-red-400 rotate-y-180 backface-hidden flex items-center justify-center p-2 flex-col gap-1 text-center shadow-2xl shadow-red-500/30">
                      <XOctagon size={20} className="text-white"/>
                      <span className="text-[10px] font-black text-white">ELIMINATED</span>
                  </div>
              </div>
          ))}
      </div>

      {/* ========================================================
          🚨 পপ-আপ: বাদ পড়া গ্রুপের নাম দেখানোর জন্য
          ======================================================== */}
      {lastFlippedGroup && (
          <div className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in zoom-in duration-300 px-4`}>
              <div className="bg-gradient-to-b from-red-950 to-black w-full max-w-2xl rounded-[3rem] border-4 border-red-600 shadow-[0_0_100px_rgba(220,38,38,0.4)] overflow-hidden flex flex-col text-center">
                  
                  {/* Danger Header */}
                  <div className="bg-red-600 py-6 px-8 flex flex-col items-center">
                      <ShieldAlert size={50} className="text-white mb-2 animate-bounce" />
                      <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-widest drop-shadow-md">
                          বাদ পড়েছে!
                      </h2>
                      <div className="bg-black/30 px-6 py-1.5 rounded-full mt-3 border border-white/20">
                          <span className="text-xl font-mono font-black text-amber-300">{lastFlippedGroup.name}</span>
                      </div>
                  </div>

                  {/* Eliminated Players List (10 Players) */}
                  <div className="p-8 bg-gray-900/50">
                      <p className="text-sm font-bold text-red-400 uppercase tracking-widest mb-6">এই ১০ জনের ভাগ্য আজ এখানেই শেষ হলো</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 text-left">
                          {lastFlippedGroup.members.map((m, i) => (
                              <div key={i} className="bg-black/50 border border-red-900/50 p-2.5 rounded-xl flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                      <XOctagon size={16} className="text-red-500 shrink-0" />
                                      <span className="font-bold text-slate-300 text-sm truncate max-w-[120px]">{m.name.split(' ')[0]}</span>
                                  </div>
                                  <span className="text-[10px] font-mono font-bold text-slate-500">{m.ticket_no}</span>
                              </div>
                          ))}
                      </div>

                      <button 
                          onClick={confirmElimination} 
                          className="mt-10 bg-white hover:bg-gray-200 text-black px-10 py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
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