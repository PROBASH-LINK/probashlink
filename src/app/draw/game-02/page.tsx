// ফাইল পাথ: src/app/draw/game-02/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, Trash2, Crosshair, Volume2, VolumeX } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
  isEliminated?: boolean;
}

export default function Game02Page() {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Animation & Selection States
  const[isScanning, setIsScanning] = useState(false);
  const[eliminatingIds, setEliminatingIds] = useState<number[]>([]);
  const[isSoundMuted, setIsSoundMuted] = useState(false);

  // 🎵 সাউন্ড রেফারেন্স
  const scanSoundRef = useRef<HTMLAudioElement | null>(null);
  const wipeoutSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // সাউন্ড ইনিশিয়ালাইজেশন
    scanSoundRef.current = new Audio("https://actions.google.com/sounds/v1/alarms/spaceship_alarm.ogg");
    wipeoutSoundRef.current = new Audio("https://actions.google.com/sounds/v1/weapons/explosion_impact.ogg");
    
    if (scanSoundRef.current) scanSoundRef.current.volume = 0.3;
    if (wipeoutSoundRef.current) wipeoutSoundRef.current.volume = 0.5;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data, error } = await supabase
        .from('winner_campaign')
        .select('id, ticket_no, name, mobile')
        .order('id', { ascending: false });
        
    if (data) setParticipants(data.map(p => ({ ...p, isEliminated: false })));
    if (error) toast.error("ডাটা লোড করতে সমস্যা হয়েছে!");
    setLoading(false);
  };

  // ==========================================
  // 🎯 THE RED ZONE LONG WIPEOUT LOGIC (30s Suspense)
  // ==========================================
  const handleRedZoneWipeout = async () => {
    if (participants.length <= 400) {
        toast.error("ডাটাবেসে ৪০০ বা তার কম ক্যান্ডিডেট আছে! এই রাউন্ড চালানোর প্রয়োজন নেই।");
        return;
    }

    const totalToDrop = participants.length - 400; // সাধারণত ১০০ জন
    setIsScanning(true);

    // 🎵 প্লে স্ক্যানিং সাউন্ড
    if (!isSoundMuted && scanSoundRef.current) {
        scanSoundRef.current.loop = true;
        scanSoundRef.current.play().catch(e => console.log("Audio play prevented:", e));
    }

    // ১. র‍্যান্ডমলি ১০০ জন লুজারকে সিলেক্ট করা
    const shuffled =[...participants].sort(() => 0.5 - Math.random());
    const losersIds = shuffled.slice(0, totalToDrop).map(p => p.id);

    // ২. ১০০ জনকে ১০টি ধাপে (প্রতি গ্রুপে ১০ জন করে) ভাগ করা
    const chunkSize = Math.ceil(totalToDrop / 10);
    const groups =[];
    for (let i = 0; i < losersIds.length; i += chunkSize) {
        groups.push(losersIds.slice(i, i + chunkSize));
    }

    let currentGroupIndex = 0;
    let accumulatedLosers: number[] =[];

    toast.error(`সতর্কতা! রেড জোন স্ক্যানিং শুরু হয়েছে...`);

    // ৩. ৩ সেকেন্ড পর পর একেকটি গ্রুপকে লাল করে ফাটানো হবে (দীর্ঘ সাসপেন্স)
    const eliminationInterval = setInterval(() => {
        if (currentGroupIndex >= groups.length) {
            clearInterval(eliminationInterval);
            finishRound(accumulatedLosers);
            return;
        }

        // 🎵 প্লে ওয়াইপআউট সাউন্ড (প্রতি ফেটে পড়ার সময়)
        if (!isSoundMuted && wipeoutSoundRef.current) {
            wipeoutSoundRef.current.currentTime = 0; // সাউন্ড রিসেট
            wipeoutSoundRef.current.play().catch(e => console.log("Audio play error:", e));
        }

        const currentGroup = groups[currentGroupIndex];
        accumulatedLosers = [...accumulatedLosers, ...currentGroup];
        
        // স্ক্রিনে ওই গ্রুপের কার্ডগুলো লাল করা
        setEliminatingIds(accumulatedLosers);
        
        // ২ সেকেন্ড পর তাদের স্ক্রিন থেকে মুছে ফেলা (গাইয়েব করা)
        setTimeout(() => {
             setParticipants(prev => prev.filter(p => !currentGroup.includes(p.id)));
        }, 2000);

        currentGroupIndex++;

    }, 3000); // প্রতি ৩ সেকেন্ডে একটি গ্রুপ বাদ পড়বে (মোট ১০টি গ্রুপ = ৩০ সেকেন্ড)
  };

  const finishRound = async (allLosersIds: number[]) => {
      // 🎵 স্ক্যানিং সাউন্ড বন্ধ করা
      if (scanSoundRef.current) {
          scanSoundRef.current.pause();
          scanSoundRef.current.currentTime = 0;
      }

      // ৪. ডাটাবেস থেকে সব লুজারকে একসাথে ডিলিট করা
      const { error } = await supabase
          .from('winner_campaign')
          .delete()
          .in('id', allLosersIds);

      if (error) {
          console.error(error);
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      } else {
          toast.success("সফলভাবে ৪০০ জনকে পরবর্তী রাউন্ডের জন্য বাছাই করা হয়েছে!");
      }

      setIsScanning(false);
      setEliminatingIds([]); // রিসেট
  };

  if (loading) {
    return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50">
            <Loader2 className="animate-spin text-red-600 mb-4" size={40} />
            <p className="font-bold text-gray-500 uppercase tracking-widest text-sm">রেড জোন প্রস্তুত হচ্ছে...</p>
        </div>
    );
  }

  return (
    <div className={`relative w-full h-full bg-gray-50 p-6 md:p-10 overflow-y-auto font-sans transition-colors duration-1000 ${isScanning ? 'bg-red-50' : 'bg-gray-50'}`}>
      <Toaster position="top-center" />

      {/* 🎯 Header Section */}
      <div className={`bg-white rounded-3xl shadow-sm border p-8 mb-8 flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden transition-colors duration-500 ${isScanning ? 'border-red-500 shadow-red-200' : 'border-gray-200'}`}>
          
          <div className={`absolute right-0 top-0 w-64 h-64 rounded-full blur-3xl -z-10 pointer-events-none transition-colors duration-500 ${isScanning ? 'bg-red-100' : 'bg-gray-100'}`}></div>

          <div>
              <div className="flex items-center gap-2 mb-2">
                  <span className="bg-red-100 text-red-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest">Game - 02</span>
                  <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1"><Trash2 size={12}/> Auto Drop</span>
              </div>
              <h1 className="text-3xl md:text-4xl font-black text-gray-900 tracking-tight uppercase flex items-center gap-3">
                  <ShieldAlert className={`${isScanning ? 'text-red-500 animate-pulse' : 'text-gray-900'}`} size={36}/>
                  রেড জোন-৪০০ জন থাকবে
              </h1>
              <p className="text-gray-500 font-bold mt-2 flex items-center gap-2">
                  টিকে আছেন: <span className="text-red-600 text-xl ml-1">{participants.length.toLocaleString()} জন</span>
                  <button onClick={() => setIsSoundMuted(!isSoundMuted)} className="ml-4 text-gray-400 hover:text-gray-700 bg-gray-100 p-1.5 rounded-md transition" title="Toggle Sound">
                      {isSoundMuted ? <VolumeX size={16}/> : <Volume2 size={16}/>}
                  </button>
              </p>
          </div>

          <button 
            onClick={handleRedZoneWipeout} 
            disabled={participants.length <= 400 || isScanning || eliminatingIds.length > 0}
            className="w-full md:w-auto bg-red-600 hover:bg-red-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-8 py-4 rounded-2xl font-black text-lg uppercase tracking-widest shadow-xl shadow-red-200 active:scale-95 transition-all flex items-center justify-center gap-3"
          >
              <Crosshair size={24} className={isScanning ? "animate-spin" : ""} /> {isScanning ? "স্ক্যানিং চলছে..." : "১০০ জনকে বাদ দিন"}
          </button>
      </div>

      {/* 🎯 Candidates Grid View */}
      <div className={`bg-white rounded-3xl shadow-sm border p-6 md:p-8 min-h-[50vh] relative transition-all duration-500 ${isScanning ? 'border-red-400 shadow-inner shadow-red-100 ring-4 ring-red-500/20' : 'border-gray-200'}`}>
          
          {/* Scanning Overlay Effect */}
          {isScanning && (
              <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden rounded-3xl">
                  <div className="w-full h-2 bg-red-500/50 shadow-[0_0_20px_rgba(239,68,68,0.8)] animate-scan-vertical"></div>
              </div>
          )}

          <h3 className="font-bold text-gray-400 uppercase tracking-widest text-xs mb-6 border-b pb-4 flex justify-between">
              <span>সারভাইভার লিস্ট ({participants.length} জন)</span>
              {isScanning && <span className="text-red-500 animate-pulse font-black">ডেঞ্জার জোন অ্যাক্টিভেটেড!</span>}
          </h3>

          <div className="flex flex-wrap justify-center gap-2 md:gap-3">
              {participants.map(p => {
                  const isDying = eliminatingIds.includes(p.id);
                  
                  return (
                  <div 
                    key={p.id} 
                    className={`px-3 py-2 rounded-xl flex items-center gap-2 transition-all duration-[1500ms] ease-in-out border
                    ${isDying 
                        ? 'bg-red-600 border-red-500 text-white scale-75 opacity-0 translate-y-10 rotate-12 blur-[2px] shadow-2xl shadow-red-500/50' // 🔴 লাল হয়ে ফেটে যাওয়ার অ্যানিমেশন
                        : 'bg-gray-50 border-gray-200 shadow-sm text-gray-700 hover:border-red-400'}`}
                  >
                      <Users size={14} className={isDying ? 'text-white/70' : 'text-gray-400'} />
                      <span className="text-xs font-bold uppercase truncate max-w-[100px] md:max-w-[120px]">{p.name.split(' ')[0]}</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-bold tracking-widest ${isDying ? 'bg-red-800/50 text-white' : 'bg-gray-200 text-gray-600'}`}>{p.ticket_no}</span>
                  </div>
              )})}
          </div>
      </div>

    </div>
  );
}