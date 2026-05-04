"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, ShieldAlert, Volume2, VolumeX, XOctagon } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
}

interface Group {
  id: number;
  name: string;
  members: Participant[];
  isEliminated: boolean;
}

export default function Game05Page() {
  const [loading, setLoading] = useState(true);
  const[groups, setGroups] = useState<Group[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [spinCount, setSpinCount] = useState(0);

  // Game States
  const [isSpinning, setIsSpinning] = useState(false);
  const [finalAngle, setFinalAngle] = useState(0);
  const [eliminatedGroup, setEliminatedGroup] = useState<Group | null>(null);
  
  // Sound States
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const spinSoundRef = useRef<HTMLAudioElement | null>(null);
  const finishSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 পারফেক্ট লাকি হুইল সাউন্ড
    spinSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2019/2019-preview.mp3"); 
    finishSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); 
    
    if(spinSoundRef.current) spinSoundRef.current.volume = 0.5;
    if(finishSoundRef.current) finishSoundRef.current.volume = 0.7;
    
    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id', { ascending: false });
    
    if (data) {
        setTotalPlayers(data.length);
        
        // 🧠 ১৫০ জনকে ৩০টি গ্রুপে (৫ জন করে) ভাগ করা হচ্ছে
        const shuffled = [...data].slice(0, 150).sort(() => 0.5 - Math.random());
        const chunkedGroups: Group[] =[];
        
        for (let i = 0; i < shuffled.length; i += 5) {
            chunkedGroups.push({
                id: (i / 5) + 1,
                name: `GROUP ${String((i / 5) + 1).padStart(2, '0')}`,
                members: shuffled.slice(i, i + 5),
                isEliminated: false
            });
        }
        setGroups(chunkedGroups);
    }
    setLoading(false);
  };

  // ==========================================
  // 🎰 100% ACCURATE SPIN LOGIC
  // ==========================================
  const handleSpinWheel = () => {
    const activeGroups = groups.filter(g => !g.isEliminated);
    if (!activeGroups.length || spinCount >= 15) {
        toast.error("রাউন্ড শেষ বা আর কোনো গ্রুপ বাকি নেই!");
        return;
    }
    
    setIsSpinning(true);
    
    if (!isSoundMuted && spinSoundRef.current) {
        spinSoundRef.current.currentTime = 0;
        spinSoundRef.current.loop = true;
        spinSoundRef.current.play().catch(e => console.log(e));
    }

    // ১. র‍্যান্ডম টার্গেট গ্রুপ সিলেক্ট
    const targetIndex = Math.floor(Math.random() * activeGroups.length);
    const targetGroup = activeGroups[targetIndex];

    // ২. পারফেক্ট অ্যাঙ্গেল ক্যালকুলেশন (কাঁটাটি ঠিক মাঝখানে থাকবে)
    const anglePerSlice = 360 / activeGroups.length;
    const targetCenterAngle = (targetIndex * anglePerSlice) + (anglePerSlice / 2);
    
    const currentRotations = Math.floor(finalAngle / 360);
    const randomSpins = 6 + Math.floor(Math.random() * 4); // ৬-১০ বার ঘুরবে
    
    // 🎯 ম্যাজিক লজিক: টার্গেট অ্যাঙ্গেলকে মাইনাস করে দিলে পয়েন্টার (0 ডিগ্রি/ডানপাশে) ঠিক টার্গেটে এসে থামবে!
    const newAngle = (currentRotations + randomSpins) * 360 - targetCenterAngle;
    
    setFinalAngle(newAngle);

    // ৩. ৮ সেকেন্ড পর স্পিন থামবে
    setTimeout(() => {
        setIsSpinning(false);
        setEliminatedGroup(targetGroup);
        
        if (spinSoundRef.current) spinSoundRef.current.pause();
        if (!isSoundMuted && finishSoundRef.current) {
            finishSoundRef.current.currentTime = 0;
            finishSoundRef.current.play().catch(e => console.log(e));
        }
    }, 8000); 
  };
  
  const confirmElimination = async () => {
      if (!eliminatedGroup) return; 
      const memberIds = eliminatedGroup.members.map(m => m.id);
      
      const { error } = await supabase.from('winner_campaign').delete().in('id', memberIds);

      if (!error) {
          toast.success(`${eliminatedGroup.name} সফলভাবে বাদ পড়েছে!`);
          setGroups(prev => prev.map(g => g.id === eliminatedGroup.id ? { ...g, isEliminated: true } : g));
          setTotalPlayers(prev => prev - eliminatedGroup.members.length);
          setSpinCount(prev => prev + 1);
          setEliminatedGroup(null);
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-blue-600 mb-4" size={40} /></div>;

  const activeGroups = groups.filter(g => !g.isEliminated);
  const totalSlices = activeGroups.length;
  const anglePerSlice = 360 / totalSlices;
  
  // 🎨 Wheel of Names Official Colors
  const colors =["#3369e8", "#d50f25", "#009925", "#eeb211"]; // Blue, Red, Green, Yellow

  return (
    <div className="relative w-full h-full bg-gray-50 p-6 md:p-8 font-sans overflow-hidden">
      <Toaster position="top-center" />
      
      {/* Header Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-6 mb-6 flex justify-between items-center relative z-10">
        <div>
          <h1 className="text-3xl md:text-4xl font-black text-gray-900 uppercase">🎰 লাকি হুইল-৭৫ জন টিকে থাকবে</h1>
          <p className="text-gray-500 font-bold mt-1">টিকে আছেন: <span className="text-blue-600 text-xl">{totalPlayers} জন</span></p>
        </div>
        <div className="flex items-center gap-4">
            <button onClick={() => setIsSoundMuted(!isSoundMuted)} className="p-3 bg-gray-100 rounded-full hover:bg-gray-200 transition text-gray-600">
                {isSoundMuted ? <VolumeX size={20}/> : <Volume2 size={20}/>}
            </button>
            <div className="text-center bg-gray-100 px-6 py-2 rounded-xl border border-gray-200">
                <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">Spins Left</p>
                <p className="text-2xl font-black text-red-600">{15 - spinCount}</p>
            </div>
        </div>
      </div>
      
      {/* ========================================================
          🎯 THE PERFECT SVG SPIN WHEEL
          ======================================================== */}
      <div className="w-full h-[65vh] flex items-center justify-center relative">
          
          {/* Wheel Container */}
          <div className="relative w-[350px] h-[350px] md:w-[500px] md:h-[500px] rounded-full shadow-[0_0_40px_rgba(0,0,0,0.15)] bg-white border-[10px] border-white z-10">
            
            {/* Rotating SVG Wheel */}
            <svg 
                viewBox="0 0 1000 1000" 
                className="w-full h-full rounded-full overflow-hidden"
                style={{ 
                    transform: `rotate(${finalAngle}deg)`, 
                    transition: 'transform 8s cubic-bezier(0.15, 0.9, 0.25, 1)' // Super smooth realistic spin
                }}
            >
                {activeGroups.map((g, i) => {
                    const startAngle = i * anglePerSlice;
                    const endAngle = (i + 1) * anglePerSlice;
                    const largeArcFlag = anglePerSlice > 180 ? 1 : 0;

                    // Calculate Path Coordinates (Trigonometry)
                    const x1 = 500 + 500 * Math.cos(Math.PI * startAngle / 180);
                    const y1 = 500 + 500 * Math.sin(Math.PI * startAngle / 180);
                    const x2 = 500 + 500 * Math.cos(Math.PI * endAngle / 180);
                    const y2 = 500 + 500 * Math.sin(Math.PI * endAngle / 180);

                    const midAngle = startAngle + anglePerSlice / 2;
                    const bgColor = colors[i % colors.length];
                    const textColor = bgColor === "#eeb211" ? "#000000" : "#ffffff"; // Yellow slice gets black text

                    return (
                        <g key={g.id}>
                            {/* Slice Path */}
                            <path 
                                d={`M 500 500 L ${x1} ${y1} A 500 500 0 ${largeArcFlag} 1 ${x2} ${y2} Z`} 
                                fill={bgColor} 
                                stroke="#ffffff" 
                                strokeWidth="3" 
                            />
                            {/* Text perfectly aligned to the right edge */}
                            <text
                                x="500" y="500"
                                fill={textColor}
                                fontSize="26"
                                fontWeight="900"
                                textAnchor="end"
                                dominantBaseline="middle"
                                style={{ fontFamily: "Arial, sans-serif", letterSpacing: "1px" }}
                                transform={`rotate(${midAngle}, 500, 500) translate(460, 0)`}
                            >
                                {g.name}
                            </text>
                        </g>
                    );
                })}
            </svg>

            {/* Center White Circle (Donut Hole) */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 md:w-32 md:h-32 bg-white rounded-full shadow-lg flex items-center justify-center border-4 border-gray-100 z-20 cursor-pointer hover:scale-105 transition-transform" onClick={handleSpinWheel}>
                <span className="font-black text-xl md:text-2xl tracking-widest text-gray-800">SPIN</span>
            </div>
            
            {/* 🎯 The Red Pointer (180 Degree Fixed - Pointing Towards Wheel) */}
            <div className="absolute top-1/2 right-[-20px] md:right-[-30px] -translate-y-1/2 z-30 drop-shadow-xl pointer-events-none">
               <svg width="40" height="40" viewBox="0 0 100 100" className="md:w-[50px] md:h-[50px]">
                   {/* Pointing LEFT towards the wheel */}
                   <polygon points="0,50 100,0 80,50 100,100" fill="#d50f25"/>
               </svg>
            </div>

          </div>
      </div>
      
      {/* ========================================================
          🚨 ELIMINATION POPUP (Danger Zone)
          ======================================================== */}
      {eliminatedGroup && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-md animate-in zoom-in-95 px-4">
              <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden border-4 border-red-600">
                  
                  <div className="bg-red-600 py-6 px-8 flex flex-col items-center">
                      <ShieldAlert size={60} className="text-white mb-2 animate-bounce" />
                      <h2 className="text-4xl font-black text-white uppercase tracking-widest">বাদ পড়েছে!</h2>
                      <div className="bg-black/20 px-6 py-2 rounded-xl mt-4 border border-white/20">
                          <span className="text-2xl font-black text-yellow-300 tracking-widest">{eliminatedGroup.name}</span>
                      </div>
                  </div>
                  
                  <div className="p-8">
                      <p className="text-sm font-bold text-red-500 uppercase tracking-widest mb-6 text-center">এই ৫ জনের প্রবাস যাত্রা আজ এখানেই শেষ হলো</p>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {eliminatedGroup.members.map((m, i) => (
                              <div key={i} className="bg-gray-50 border border-gray-200 p-4 rounded-xl flex items-center justify-between shadow-sm">
                                  <div className="flex items-center gap-3">
                                      <XOctagon size={20} className="text-red-500" />
                                      <span className="font-bold text-gray-800 text-base">{m.name.split(' ')[0]}</span>
                                  </div>
                                  <span className="text-xs font-mono font-bold text-gray-400 bg-gray-200 px-2 py-1 rounded">{m.ticket_no}</span>
                              </div>
                          ))}
                      </div>

                      <button 
                          onClick={confirmElimination} 
                          className="mt-8 w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          চালিয়ে যান
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}