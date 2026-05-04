// ফাইল পাথ: src/app/draw/game-07/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, Swords, Trophy, Target, HeartPulse, XOctagon } from "lucide-react"; // 🎯 XOctagon যুক্ত করা হলো
import toast, { Toaster } from "react-hot-toast";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";

// ... (আপনার আগের ফাইলের বাকি সব কোড এখান থেকে শুরু হবে)

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

export default function Game08Page() {
  const { width, height } = useWindowSize();
  const [loading, setLoading] = useState(true);
  
  const[redTeam, setRedTeam] = useState<Participant[]>([]);
  const [blueTeam, setBlueTeam] = useState<Participant[]>([]);
  
  // Game States
  const[isRevealing, setIsRevealing] = useState(false);
  const[countdown, setCountdown] = useState<number | null>(null);
  const[winningTeam, setWinningTeam] = useState<"RED" | "BLUE" | null>(null);
  const[eliminatedTeam, setEliminatedTeam] = useState<Participant[] | null>(null);

  // Sound States
  const suspenseSoundRef = useRef<HTMLAudioElement | null>(null);
  const explosionSoundRef = useRef<HTMLAudioElement | null>(null);
  const winSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    suspenseSoundRef.current = new Audio("https://actions.google.com/sounds/v1/alarms/heartbeat_monitor.ogg"); 
    explosionSoundRef.current = new Audio("https://actions.google.com/sounds/v1/weapons/explosion_impact.ogg"); 
    winSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); 
    
    if(suspenseSoundRef.current) suspenseSoundRef.current.volume = 0.8;
    if(explosionSoundRef.current) explosionSoundRef.current.volume = 0.8;
    if(winSoundRef.current) winSoundRef.current.volume = 0.6;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ২৫ জনকে রেড টিম এবং ২৫ জনকে ব্লু টিমে ভাগ করা হচ্ছে
        const shuffled = [...data].slice(0, 50).sort(() => 0.5 - Math.random());
        
        setRedTeam(shuffled.slice(0, 25));
        setBlueTeam(shuffled.slice(25, 50));
    }
    setLoading(false);
  };

  // ==========================================
  // ⚔️ THE BATTLE REVEAL LOGIC
  // ==========================================
  const handleRevealWinner = () => {
      if (winningTeam) {
          toast.error("এই রাউন্ড ইতিমধ্যে শেষ হয়েছে!");
          return;
      }

      setIsRevealing(true);
      setCountdown(5);

      // 🎵 প্লে সাসপেন্স (হার্টবিট) সাউন্ড
      if (suspenseSoundRef.current) {
          suspenseSoundRef.current.currentTime = 0;
          suspenseSoundRef.current.loop = true;
          suspenseSoundRef.current.play().catch(e => console.log(e));
      }

      let count = 5;
      const timer = setInterval(() => {
          count -= 1;
          setCountdown(count);

          if (count <= 0) {
              clearInterval(timer);
              finalizeBattle();
          }
      }, 1000);
  };

  const finalizeBattle = async () => {
      // 🎵 সাউন্ড পরিবর্তন
      if (suspenseSoundRef.current) suspenseSoundRef.current.pause();

      // র‍্যান্ডমলি একটি দলকে বিজয়ী ঘোষণা করা
      const isRedWinner = Math.random() > 0.5;
      const winner = isRedWinner ? "RED" : "BLUE";
      const losers = isRedWinner ? blueTeam : redTeam;

      setWinningTeam(winner);
      setEliminatedTeam(losers);

      // 🎵 প্লে এক্সপ্লোশন এবং উইন সাউন্ড
      if (explosionSoundRef.current) {
          explosionSoundRef.current.currentTime = 0;
          explosionSoundRef.current.play().catch(e => console.log(e));
      }
      setTimeout(() => {
          if (winSoundRef.current) winSoundRef.current.play().catch(e => console.log(e));
      }, 500);

      // 🎯 ডাটাবেস থেকে ২৫ জনকে (পরাজিত দলকে) ডিলিট করা
      const memberIds = losers.map(m => m.id);
      const { error } = await supabase.from('winner_campaign').delete().in('id', memberIds);

      if (error) {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      } else {
          toast.success(`${winner} Team জিতেছে! ২৫ জন সফলভাবে বাদ পড়েছে!`);
      }
      setIsRevealing(false);
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900"><Loader2 className="animate-spin text-white mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-slate-900 font-sans overflow-hidden text-white flex flex-col">
      <Toaster position="top-center" />
      {winningTeam && <Confetti width={width} height={height} numberOfPieces={800} recycle={false} style={{ zIndex: 100 }} />}

      {/* 🎯 Header Section */}
      <div className="p-6 md:p-8 flex justify-between items-center relative z-10 bg-slate-800/50 backdrop-blur-md border-b border-slate-700">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-purple-500/20 text-purple-400 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-purple-500/30">Game - 08</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-white uppercase flex items-center gap-3 tracking-widest drop-shadow-md">
            <span className="text-4xl">⚔️</span> টিম ব্যাটেল-২৫ জন টিকে থাকবে।
          </h1>
          <p className="text-gray-400 font-bold mt-2">মোট প্রতিযোগী: <span className="text-white text-xl mx-1">৫০ জন</span> (২৫ জন বাদ পড়বে)</p>
        </div>
        
        <button 
            onClick={handleRevealWinner}
            disabled={isRevealing || winningTeam !== null}
            className="bg-gradient-to-r from-red-600 to-blue-600 hover:from-red-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white px-10 py-5 rounded-2xl font-black text-xl uppercase tracking-widest shadow-2xl shadow-indigo-500/30 active:scale-95 transition-all flex items-center gap-3 border-2 border-white/20"
        >
            {isRevealing ? <HeartPulse className="animate-ping" size={24}/> : <Swords size={24}/>}
            {isRevealing ? "ফলাফল আসছে..." : "REVEAL WINNER"}
        </button>
      </div>
      
      {/* ========================================================
          🎯 THE BATTLEGROUND (Red vs Blue)
          ======================================================== */}
      <div className="flex-1 flex flex-col md:flex-row w-full relative z-10">
          
          {/* 🔴 RED TEAM */}
          <div className={`flex-1 p-6 md:p-10 flex flex-col items-center transition-all duration-[1500ms]
              ${winningTeam === "RED" ? 'bg-red-600/20 scale-105 shadow-[0_0_100px_rgba(220,38,38,0.3)] z-20' : 
                winningTeam === "BLUE" ? 'opacity-20 scale-95 grayscale blur-[2px]' : 'bg-red-900/10 hover:bg-red-900/20'}
          `}>
              <div className="text-center mb-8">
                  <ShieldAlert size={60} className={`mx-auto mb-4 ${winningTeam === "RED" ? 'text-red-500 animate-bounce' : 'text-red-500/50'}`} />
                  <h2 className="text-5xl font-black text-red-500 uppercase tracking-widest drop-shadow-[0_5px_10px_rgba(220,38,38,0.5)]">Team Red</h2>
                  <p className="text-red-300/70 font-bold mt-2 tracking-widest">25 PLAYERS</p>
              </div>

              {/* Red Team Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 w-full max-w-2xl">
                  {redTeam.map(p => (
                      <div key={p.id} className={`p-3 rounded-xl border text-center transition-all duration-500 flex flex-col items-center justify-center h-20
                          ${winningTeam === "RED" ? 'bg-red-500 border-red-400 shadow-lg shadow-red-500/50' : 
                            winningTeam === "BLUE" ? 'bg-red-950/30 border-red-900/50 text-red-500/30 line-through' : 'bg-slate-800 border-red-500/30 text-slate-300'}`}
                      >
                          <span className="font-bold text-xs uppercase truncate w-full">{p.name.split(' ')[0]}</span>
                          <span className={`text-[9px] font-mono mt-1 ${winningTeam === "RED" ? 'text-white' : 'text-red-400/50'}`}>{p.ticket_no}</span>
                      </div>
                  ))}
              </div>
          </div>

          {/* ⚡ VS Divider */}
          <div className="w-full md:w-24 flex items-center justify-center bg-slate-950 border-x border-slate-800 relative z-30">
              {isRevealing ? (
                  <div className="text-8xl font-black text-white animate-ping drop-shadow-[0_0_30px_rgba(255,255,255,0.8)]">
                      {countdown}
                  </div>
              ) : winningTeam ? (
                  <Trophy size={60} className="text-yellow-400 animate-bounce drop-shadow-[0_0_20px_rgba(250,204,21,0.6)]" />
              ) : (
                  <div className="bg-slate-800 p-4 rounded-full border-4 border-slate-700 shadow-2xl">
                      <Swords size={40} className="text-slate-400" />
                  </div>
              )}
          </div>

          {/* 🔵 BLUE TEAM */}
          <div className={`flex-1 p-6 md:p-10 flex flex-col items-center transition-all duration-[1500ms]
              ${winningTeam === "BLUE" ? 'bg-blue-600/20 scale-105 shadow-[0_0_100px_rgba(37,99,235,0.3)] z-20' : 
                winningTeam === "RED" ? 'opacity-20 scale-95 grayscale blur-[2px]' : 'bg-blue-900/10 hover:bg-blue-900/20'}
          `}>
              <div className="text-center mb-8">
                  <Target size={60} className={`mx-auto mb-4 ${winningTeam === "BLUE" ? 'text-blue-500 animate-bounce' : 'text-blue-500/50'}`} />
                  <h2 className="text-5xl font-black text-blue-500 uppercase tracking-widest drop-shadow-[0_5px_10px_rgba(37,99,235,0.5)]">Team Blue</h2>
                  <p className="text-blue-300/70 font-bold mt-2 tracking-widest">25 PLAYERS</p>
              </div>

              {/* Blue Team Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 w-full max-w-2xl">
                  {blueTeam.map(p => (
                      <div key={p.id} className={`p-3 rounded-xl border text-center transition-all duration-500 flex flex-col items-center justify-center h-20
                          ${winningTeam === "BLUE" ? 'bg-blue-500 border-blue-400 shadow-lg shadow-blue-500/50' : 
                            winningTeam === "RED" ? 'bg-blue-950/30 border-blue-900/50 text-blue-500/30 line-through' : 'bg-slate-800 border-blue-500/30 text-slate-300'}`}
                      >
                          <span className="font-bold text-xs uppercase truncate w-full">{p.name.split(' ')[0]}</span>
                          <span className={`text-[9px] font-mono mt-1 ${winningTeam === "BLUE" ? 'text-white' : 'text-blue-400/50'}`}>{p.ticket_no}</span>
                      </div>
                  ))}
              </div>
          </div>

      </div>
      
      {/* ========================================================
          🚨 WINNER & ELIMINATION POPUP
          ======================================================== */}
      {winningTeam && eliminatedTeam && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md animate-in zoom-in-95 px-4 pointer-events-none">
              <div className="bg-slate-900 w-full max-w-3xl rounded-[3rem] shadow-[0_0_150px_rgba(0,0,0,0.8)] overflow-hidden border-4 border-slate-700 flex flex-col text-center">
                  
                  {/* Celebration Header */}
                  <div className={`py-10 px-8 flex flex-col items-center ${winningTeam === 'RED' ? 'bg-red-600' : 'bg-blue-600'}`}>
                      <Trophy size={80} className="text-white mb-4 animate-bounce drop-shadow-lg" />
                      <h2 className="text-5xl md:text-6xl font-black text-white uppercase tracking-widest drop-shadow-xl">
                          TEAM {winningTeam} WINS!
                      </h2>
                      <p className="text-white/80 font-bold mt-3 text-lg tracking-widest">২৫ জন পরবর্তী রাউন্ডে চলে গেল!</p>
                  </div>
                  
                  <div className="p-8">
                      <p className="text-sm font-bold text-slate-500 uppercase tracking-widest mb-6">দুঃখজনকভাবে Team {winningTeam === 'RED' ? 'Blue' : 'Red'} এর ২৫ জন আজ বাদ পড়লো</p>
                      
                      <div className="bg-slate-800 rounded-2xl p-6 border border-slate-700 max-h-48 overflow-y-auto scrollbar-hide text-left">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                              {eliminatedTeam.map((m, i) => (
                                  <div key={i} className="flex items-center gap-3 opacity-50">
                                      <XOctagon size={14} className="text-red-500 shrink-0" />
                                      <span className="font-bold text-slate-400 text-xs truncate w-full line-through">{m.name}</span>
                                  </div>
                              ))}
                          </div>
                      </div>

                      <button 
                          onClick={() => window.location.reload()} 
                          className="mt-8 w-full bg-white hover:bg-gray-200 text-black py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform pointer-events-auto"
                      >
                          পরবর্তী গেমের জন্য প্রস্তুত হোন
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}