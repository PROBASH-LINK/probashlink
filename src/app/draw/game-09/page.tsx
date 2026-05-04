// ফাইল পাথ: src/app/draw/game-10/page.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { Users, Loader2, ShieldAlert, Swords, CheckCircle, XOctagon, Flame } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Confetti from "react-confetti";
import { useWindowSize } from "react-use";

interface Participant {
  id: number;
  ticket_no: string;
  name: string;
  mobile: string;
}

interface Matchup {
  id: number;
  player1: Participant;
  player2: Participant;
  winner: Participant | null;
  loser: Participant | null;
  isRevealed: boolean;
}

export default function Game10Page() {
  const { width, height } = useWindowSize();
  const [loading, setLoading] = useState(true);
  const [matchups, setMatchups] = useState<Matchup[]>([]);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const[revealedCount, setRevealedCount] = useState(0);

  // Game States
  const[isRevealing, setIsRevealing] = useState<number | null>(null);
  const[eliminatedPlayer, setEliminatedPlayer] = useState<Participant | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  // Sound States
  const heartbeatSoundRef = useRef<HTMLAudioElement | null>(null);
  const shatterSoundRef = useRef<HTMLAudioElement | null>(null);
  const successSoundRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    // 🎵 সাউন্ড ইনিশিয়ালাইজেশন
    heartbeatSoundRef.current = new Audio("https://actions.google.com/sounds/v1/alarms/heartbeat_monitor.ogg");
    shatterSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3"); // Glass Shatter
    successSoundRef.current = new Audio("https://assets.mixkit.co/active_storage/sfx/2000/2000-preview.mp3"); // Safe Chime
    
    if(heartbeatSoundRef.current) heartbeatSoundRef.current.volume = 0.8;
    if(shatterSoundRef.current) shatterSoundRef.current.volume = 0.6;
    if(successSoundRef.current) successSoundRef.current.volume = 0.5;

    fetchData();
  },[]);

  const fetchData = async () => {
    setLoading(true);
    const { data } = await supabase.from('winner_campaign').select('*').order('id');
    
    if (data) {
        // 🧠 ২০ জনকে আনা হচ্ছে (আগের রাউন্ড থেকে ২০ জন টিকে আছে ধরে)
        const shuffled = [...data].slice(0, 20).sort(() => 0.5 - Math.random());
        setTotalPlayers(shuffled.length);
        
        // ২০ জনকে ১০টি জোড়ায় (1 VS 1) ভাগ করা হচ্ছে
        const pairs: Matchup[] =[];
        for (let i = 0; i < shuffled.length; i += 2) {
            if (shuffled[i] && shuffled[i+1]) {
                pairs.push({
                    id: (i / 2) + 1,
                    player1: shuffled[i],
                    player2: shuffled[i+1],
                    winner: null,
                    loser: null,
                    isRevealed: false
                });
            }
        }
        setMatchups(pairs);
    }
    setLoading(false);
  };

  // ==========================================
  // 🌉 GLASS BRIDGE REVEAL LOGIC (1 VS 1)
  // ==========================================
  const handleRevealMatch = (matchId: number) => {
      const match = matchups.find(m => m.id === matchId);
      if (!match || match.isRevealed || isRevealing !== null) return;

      setIsRevealing(matchId);

      // 🎵 প্লে হার্টবিট সাসপেন্স
      if (heartbeatSoundRef.current) {
          heartbeatSoundRef.current.currentTime = 0;
          heartbeatSoundRef.current.loop = true;
          heartbeatSoundRef.current.play().catch(e => console.log(e));
      }

      // ১. ৫ সেকেন্ডের সাসপেন্স শেষে ফলাফল
      setTimeout(() => {
          if (heartbeatSoundRef.current) heartbeatSoundRef.current.pause();

          // র‍্যান্ডমলি একজনকে উইনার ও একজনকে লুজার করা
          const isPlayer1Winner = Math.random() > 0.5;
          const winner = isPlayer1Winner ? match.player1 : match.player2;
          const loser = isPlayer1Winner ? match.player2 : match.player1;

          // 🎵 প্লে গ্লাস শ্যাটার (কাঁচ ভাঙা) সাউন্ড
          if (shatterSoundRef.current) {
              shatterSoundRef.current.currentTime = 0;
              shatterSoundRef.current.play().catch(e => console.log(e));
          }

          // 🎵 প্লে সাকসেস সাউন্ড (উইনারের জন্য)
          setTimeout(() => {
              if (successSoundRef.current) {
                  successSoundRef.current.currentTime = 0;
                  successSoundRef.current.play().catch(e => console.log(e));
              }
          }, 500);

          // স্টেট আপডেট করা
          setMatchups(prev => prev.map(m => 
              m.id === matchId ? { ...m, winner, loser, isRevealed: true } : m
          ));
          
          setEliminatedPlayer(loser);
          setIsRevealing(null);

      }, 1500); // 1.5 seconds suspense heartbeat
  };
  
  const confirmElimination = async () => {
      if (!eliminatedPlayer) return; 

      // 🎯 ডাটাবেস থেকে লুজারকে ডিলিট করা
      const { error } = await supabase.from('winner_campaign').delete().eq('id', eliminatedPlayer.id);

      if (!error) {
          toast.success(`${eliminatedPlayer.name} সফলভাবে বাদ পড়েছে!`);
          setTotalPlayers(prev => prev - 1);
          setRevealedCount(prev => prev + 1);
          setEliminatedPlayer(null);

          // ১০ জনের রেজাল্ট বের হয়ে গেলে সেলিব্রেশন
          if (revealedCount + 1 >= 10) {
              setShowConfetti(true);
              setTimeout(() => setShowConfetti(false), 5000);
          }
      } else {
          toast.error("ডাটা ডিলিট করতে সমস্যা হয়েছে!");
      }
  };

  if(loading) return <div className="w-full h-full flex flex-col items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-orange-500 mb-4" size={40} /></div>;

  return (
    <div className="relative w-full h-full bg-gray-50 p-6 md:p-8 font-sans overflow-hidden">
      <Toaster position="top-center" />
      {showConfetti && <Confetti width={width} height={height} numberOfPieces={500} recycle={true} style={{ zIndex: 99999 }} />}

      {/* 🎯 Header Section (Light Theme) */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200 p-8 mb-8 flex justify-between items-center relative z-10">
        <div>
          <div className="flex items-center gap-2 mb-2">
              <span className="bg-orange-100 text-orange-700 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-orange-200">Game - 10</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-black text-gray-900 uppercase flex items-center gap-3">
            <Flame size={36} className="text-orange-500 animate-pulse"/> 
            গ্লাস ব্রিজ সারভাইভাল (১ vs ১)- ১০ জন টিকে থাকবে
          </h1>
          <p className="text-gray-500 font-bold mt-2">টিকে আছেন: <span className="text-orange-600 text-xl mx-1">{totalPlayers} জন</span></p>
        </div>
        
        <div className="text-center bg-gray-50 px-8 py-4 rounded-2xl border border-gray-200 shadow-inner">
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-1">ম্যাচ বাকি আছে</p>
            <p className="text-3xl font-black text-orange-600">{10 - revealedCount} <span className="text-sm text-gray-500">/ 10</span></p>
        </div>
      </div>
      
      {/* ========================================================
          🌉 THE GLASS BRIDGE GRID (10 Pairs)
          ======================================================== */}
      <div className="w-full flex items-center justify-center relative pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full max-w-6xl mx-auto">
              {matchups.map((match) => {
                  const isActive = isRevealing === match.id;
                  
                  return (
                    <div 
                        key={match.id} 
                        className={`relative bg-white rounded-2xl border flex items-center justify-between p-4 md:p-6 transition-all duration-300 transform
                        ${match.isRevealed ? 'border-gray-200 shadow-sm' : isActive ? 'border-orange-400 shadow-[0_0_30px_rgba(249,115,22,0.4)] scale-[1.02] z-20' : 'border-gray-300 shadow-md hover:border-orange-300'}`}
                    >
                        
                        {/* Player 1 (Left Side) */}
                        <div className={`flex-1 text-center transition-all duration-700
                            ${match.isRevealed && match.loser?.id === match.player1.id ? 'opacity-20 scale-75 blur-sm translate-y-10 rotate-12 grayscale pointer-events-none' : match.isRevealed && match.winner?.id === match.player1.id ? 'scale-110' : ''}`}
                        >
                            <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-3 border-4 shadow-sm transition-colors duration-500
                                ${match.isRevealed && match.winner?.id === match.player1.id ? 'bg-green-50 border-green-500 text-green-600' : 'bg-gray-50 border-gray-200 text-gray-400'}`}>
                                {match.isRevealed && match.winner?.id === match.player1.id ? <CheckCircle size={32}/> : <Users size={28}/>}
                            </div>
                            <h3 className={`text-sm md:text-base font-black uppercase truncate px-2 ${match.isRevealed && match.winner?.id === match.player1.id ? 'text-green-600' : 'text-gray-800'}`}>
                                {match.player1.name.split(' ')[0]}
                            </h3>
                            <p className="text-[10px] font-mono text-gray-500 mt-1">{match.player1.ticket_no}</p>
                        </div>

                        {/* VS Button (Center) */}
                        <div className="mx-4 relative z-30">
                            <button 
                                onClick={() => handleRevealMatch(match.id)}
                                disabled={match.isRevealed || isRevealing !== null}
                                className={`w-16 h-16 rounded-full flex items-center justify-center border-4 font-black text-xl transition-all shadow-md
                                ${match.isRevealed ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed' : isActive ? 'bg-orange-500 border-orange-300 text-white animate-ping' : 'bg-blue-600 border-blue-200 text-white hover:bg-blue-700 hover:scale-110 cursor-pointer'}`}
                            >
                                VS
                            </button>
                        </div>

                        {/* Player 2 (Right Side) */}
                        <div className={`flex-1 text-center transition-all duration-700
                            ${match.isRevealed && match.loser?.id === match.player2.id ? 'opacity-20 scale-75 blur-sm translate-y-10 -rotate-12 grayscale pointer-events-none' : match.isRevealed && match.winner?.id === match.player2.id ? 'scale-110' : ''}`}
                        >
                            <div className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-3 border-4 shadow-sm transition-colors duration-500
                                ${match.isRevealed && match.winner?.id === match.player2.id ? 'bg-green-50 border-green-500 text-green-600' : 'bg-gray-50 border-gray-200 text-gray-400'}`}>
                                {match.isRevealed && match.winner?.id === match.player2.id ? <CheckCircle size={32}/> : <Users size={28}/>}
                            </div>
                            <h3 className={`text-sm md:text-base font-black uppercase truncate px-2 ${match.isRevealed && match.winner?.id === match.player2.id ? 'text-green-600' : 'text-gray-800'}`}>
                                {match.player2.name.split(' ')[0]}
                            </h3>
                            <p className="text-[10px] font-mono text-gray-500 mt-1">{match.player2.ticket_no}</p>
                        </div>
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
                  
                  {/* Danger Header */}
                  <div className="bg-red-50 w-full py-10 flex flex-col items-center border-b border-red-100">
                      <ShieldAlert size={70} className="text-red-500 mb-6 animate-bounce drop-shadow-sm" />
                      <h2 className="text-3xl font-black text-red-600 uppercase tracking-widest drop-shadow-sm mb-2">
                          খসে পড়লো!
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
                          onClick={confirmElimination} 
                          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black text-lg uppercase tracking-widest shadow-lg active:scale-95 transition-transform"
                      >
                          পরবর্তী ম্যাচ
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}