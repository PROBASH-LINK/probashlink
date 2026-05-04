"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, Target, Volume2, VolumeX, XOctagon, Dna } from "lucide-react"; // 🎯 ShieldAlert ইম্পোর্ট করা হলো
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
  passport_no: string;
}

interface Group {
  id: number;
  name: string;
  members: Participant[];
  isEliminated: boolean;
}

export default function Game03Page() {
  const [loading, setLoading] = useState(true);
  const [groups, setGroups] = useState<Group[]>([]);
  const[totalPlayers, setTotalPlayers] = useState(0);

  // Game States
  const [spinCount, setSpinCount] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const[isSuspenseMode, setIsSuspenseMode] = useState(false);
  const[currentSpinText, setCurrentSpinText] = useState<string>("READY");
  const [eliminatedGroup, setEliminatedGroup] = useState<Group | null>(null);

  // Sound States
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const spinSoundRef = useRef<HTMLAudioElement | null>(null);
  const suspenseSoundRef = useRef<HTMLAudioElement | null>(null); 
  const crashSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    spinSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3");
    suspenseSoundRef.current = new Audio("https://actions.google.com/sounds/v1/alarms/heartbeat_monitor.ogg");
    crashSoundRef.current = new Audio("https://actions.google.com/sounds/v1/weapons/explosion_impact.ogg");
    
    if (spinSoundRef.current) spinSoundRef.current.volume = 0.5;
    if (suspenseSoundRef.current) suspenseSoundRef.current.volume = 0.6;
    if (crashSoundRef.current) crashSoundRef.current.volume = 0.8;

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
        setLoading(false);
        return;
    }

    if (data) {
        setTotalPlayers(data.length);
        
        const shuffled = [...data].sort(() => 0.5 - Math.random());
        const chunkedGroups: Group[] =[];
        
        for (let i = 0; i < shuffled.length; i += 10) {
            chunkedGroups.push({
                id: (i / 10) + 1,
                name: `GROUP ${String((i / 10) + 1).padStart(2, '0')}`,
                members: shuffled.slice(i, i + 10),
                isEliminated: false
            });
        }
        setGroups(chunkedGroups);
    }
    setLoading(false);
  };

  // ==========================================
  // 🎰 THE LUCKY WHEEL SPIN LOGIC
  // ==========================================
  const handleSpinWheel = () => {
      const activeGroups = groups.filter(g => !g.isEliminated);
      
      if (activeGroups.length === 0) {
          toast.error("সব গ্রুপ ইতিমধ্যে বাদ পড়েছে!");
          return;
      }
      if (spinCount >= 10) {
          toast.error("১০টি স্পিন সম্পন্ন হয়েছে! রাউন্ড শেষ।");
          return;
      }

      setIsSpinning(true);

      // 🎵 প্লে স্পিন সাউন্ড
      if (!isSoundMuted && spinSoundRef.current) {
          spinSoundRef.current.currentTime = 0;
          spinSoundRef.current.loop = true;
          spinSoundRef.current.play().catch(e => console.log("Audio play prevented", e));
      }

      const randomTargetIndex = Math.floor(Math.random() * activeGroups.length);
      const targetGroup = activeGroups[randomTargetIndex];

      let ticks = 0;
      const spinInterval = setInterval(() => {
          const randomDisplayGroup = activeGroups[Math.floor(Math.random() * activeGroups.length)];
          setCurrentSpinText(randomDisplayGroup.name);
          ticks++;

          // ৫ সেকেন্ড পর স্পিন থামবে
          if (ticks > 50) {
              clearInterval(spinInterval);
              setCurrentSpinText(targetGroup.name); 
              
              if (spinSoundRef.current) spinSoundRef.current.pause();
              
              // 🎵 🎯 সাসপেন্স সাউন্ড প্লে করা হচ্ছে
              if (!isSoundMuted && suspenseSoundRef.current) {
                  suspenseSoundRef.current.currentTime = 0;
                  suspenseSoundRef.current.play().catch(e => console.log("Audio play prevented", e));
              }

              setIsSpinning(false);
              setIsSuspenseMode(true); 

              // ৬ সেকেন্ড পর ফাইনাল পপ-আপ আসবে
              setTimeout(() => {
                  finalizeElimination(targetGroup);
              }, 6000);
          }
      }, 100);
  };

  const finalizeElimination = async (group: Group) => {
      // 🎵 হার্টবিট সাউন্ড বন্ধ করে ক্র্যাশ সাউন্ড প্লে করা
      if (suspenseSoundRef.current) suspenseSoundRef.current.pause();
      if (!isSoundMuted && crashSoundRef.current) {
          crashSoundRef.current.currentTime = 0;
          crashSoundRef.current.play().catch(e => console.log("Audio play error", e));
      }

      setIsSuspenseMode(false);
      setEliminatedGroup(group); 

      // ডাটাবেস থেকে এই ১০ জনকে ডিলিট করা
      const memberIds = group.members.map(m => m.id);
      const { error } = await supabase.from('winner_campaign').delete().in('id', memberIds);

      if (!error) {
          setGroups(prev => prev.map(g => g.id === group.id ? { ...g, isEliminated: true } : g));
          setTotalPlayers(prev => prev - group.members.length);
          setSpinCount(prev => prev + 1);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if (loading) {
    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#0B1120]">
            <Loader2 className="animate-spin text-blue-500 mb-4" size={40} />
            <p className="font-bold text-gray-400 uppercase tracking-widest text-sm">গ্রুপ তৈরি করা হচ্ছে...</p>
        </div>
    );
  }

  // (বাকি HTML কোডটি এখানে যোগ করা হবে)
    return (
    <div className={`relative w-full h-full bg-[#0B1120] text-white font-sans flex flex-col md:flex-row overflow-hidden`}>
      <Toaster position="top-center" />

      <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full blur-[150px] -z-10 pointer-events-none transition-colors duration-1000 ${isSuspenseMode ? 'bg-red-900/30' : 'bg-blue-900/20'}`}></div>

      <div className="w-full md:w-2/3 h-full p-6 md:p-8 flex flex-col border-r border-slate-800 relative z-10">
          
          <div className="flex justify-between items-end mb-6">
              <div>
                  <h1 className="text-3xl md:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400 uppercase tracking-tight flex items-center gap-3">
                      <Target size={36} className="text-blue-500"/>
                      লাকি হুইল ড্রপ-৩০০ জন টিকে থাকবে
                  </h1>
                  <p className="text-slate-400 font-bold mt-2">মোট প্রতিযোগী: <span className="text-white text-xl ml-1">{totalPlayers} জন</span></p>
              </div>
              <div className="text-right">
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-1">Spins Left</p>
                  <p className="text-3xl font-black text-red-500">{10 - spinCount} <span className="text-sm text-slate-400">/ 10</span></p>
              </div>
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-hide bg-slate-900/50 p-6 rounded-3xl border border-slate-800 shadow-inner">
              <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {groups.map(g => (
                      <div 
                        key={g.id} 
                        className={`p-4 rounded-2xl flex flex-col items-center justify-center text-center transition-all duration-500 border-2
                        ${g.isEliminated 
                            ? 'bg-red-950/30 border-red-900/50 opacity-40 scale-95 grayscale-[50%]' 
                            : 'bg-gradient-to-b from-slate-800 to-slate-900 border-slate-700 shadow-lg hover:border-blue-500'}`}
                      >
                          {g.isEliminated ? <XOctagon size={24} className="text-red-500 mb-2"/> : <Users size={24} className="text-blue-400 mb-2 opacity-70"/>}
                          <h3 className={`font-black text-sm md:text-base tracking-widest ${g.isEliminated ? 'text-red-500 line-through' : 'text-white'}`}>
                              {g.name}
                          </h3>
                          <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">{g.members.length} Players</p>
                      </div>
                  ))}
              </div>
          </div>
      </div>

      <div className="w-full md:w-1/3 h-full p-8 flex flex-col items-center justify-center relative z-10 bg-slate-900/40 backdrop-blur-sm">
          
          <button onClick={() => setIsSoundMuted(!isSoundMuted)} className="absolute top-6 right-6 text-slate-500 hover:text-white transition bg-slate-800 p-2 rounded-full">
              {isSoundMuted ? <VolumeX size={18}/> : <Volume2 size={18}/>}
          </button>

          <h2 className="text-2xl font-black text-slate-300 uppercase tracking-widest mb-10 text-center">
              Elimination <br/><span className="text-red-500">Spinner</span>
          </h2>

          <div className={`w-64 h-64 rounded-full border-8 flex items-center justify-center mb-12 transition-all duration-500
              ${isSpinning ? 'border-blue-500 shadow-[0_0_50px_rgba(59,130,246,0.5)] animate-pulse' : 
                isSuspenseMode ? 'border-red-600 shadow-[0_0_100px_rgba(220,38,38,0.8)] scale-110 animate-ping' : 'border-slate-700 bg-slate-900 shadow-lg'}`}>
              
              <div className="text-center relative z-10">
                  <p className={`text-[10px] font-black uppercase tracking-widest mb-2 ${isSuspenseMode ? 'text-red-400 animate-bounce' : 'text-slate-500'}`}>
                      {isSuspenseMode ? "Danger Zone!" : "Selected Group"}
                  </p>
                  <h3 className={`text-4xl font-black tracking-widest transition-colors duration-300 ${isSpinning ? 'text-white blur-[1px]' : isSuspenseMode ? 'text-red-500 drop-shadow-md' : 'text-amber-500'}`}>
                      {currentSpinText}
                  </h3>
              </div>
          </div>

          <button 
            onClick={handleSpinWheel}
            disabled={isSpinning || isSuspenseMode || spinCount >= 10 || groups.filter(g => !g.isEliminated).length === 0}
            className="w-full max-w-[250px] bg-red-600 hover:bg-red-700 disabled:bg-slate-800 disabled:text-slate-600 disabled:cursor-not-allowed text-white py-5 rounded-2xl font-black text-xl uppercase tracking-widest shadow-xl shadow-red-600/20 active:scale-95 transition-all flex items-center justify-center gap-3"
          >
              {isSpinning || isSuspenseMode ? <Loader2 size={24} className="animate-spin" /> : <Dna size={24} />}
              {isSpinning ? "Spinning..." : isSuspenseMode ? "Wait..." : "SPIN NOW"}
          </button>

          <p className="text-xs text-slate-500 font-bold uppercase mt-6 text-center">
              প্রতি স্পিনে ১টি গ্রুপ (১০ জন) চিরতরে বাদ পড়বে!
          </p>
      </div>

      {eliminatedGroup && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in zoom-in duration-300 px-4">
              <div className="bg-gradient-to-b from-red-950 to-black w-full max-w-2xl rounded-[3rem] border-4 border-red-600 shadow-[0_0_100px_rgba(220,38,38,0.4)] overflow-hidden flex flex-col text-center">
                  <div className="bg-red-600 py-6 px-8 flex flex-col items-center">
                      <ShieldAlert size={50} className="text-white mb-2 animate-bounce" />
                      <h2 className="text-4xl font-black text-white uppercase tracking-widest drop-shadow-md">
                          Eliminated!
                      </h2>
                      <div className="bg-black/30 px-6 py-1.5 rounded-full mt-3 border border-white/20">
                          <span className="text-xl font-mono font-black text-amber-300">{eliminatedGroup.name}</span>
                      </div>
                  </div>

                  <div className="p-8">
                      <p className="text-sm font-bold text-red-400 uppercase tracking-widest mb-6">এই ১০ জনের প্রবাস যাত্রা এখানেই শেষ হলো</p>
                      
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 text-left">
                          {eliminatedGroup.members.map((m, i) => (
                              <div key={i} className="bg-black/50 border border-red-900/50 p-3 rounded-xl flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                      <XOctagon size={16} className="text-red-500 shrink-0" />
                                      <span className="font-bold text-slate-300 text-sm truncate max-w-[120px]">{m.name.split(' ')[0]}</span>
                                  </div>
                                  <span className="text-xs font-mono font-bold text-slate-500">{m.ticket_no}</span>
                              </div>
                          ))}
                      </div>

                      <button 
                          onClick={() => setEliminatedGroup(null)} 
                          className="mt-10 bg-white hover:bg-gray-200 text-black px-10 py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          Close & Continue
                      </button>
                  </div>
              </div>
          </div>
      )}

    </div>
  );
}