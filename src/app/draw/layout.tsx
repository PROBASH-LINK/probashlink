// ফাইল পাথ: src/app/draw/layout.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
  Users, Target, ShieldAlert, Zap, Flame, Trophy, 
  Skull, Crown, Swords, Home, Briefcase, Bomb, 
  Target as Sniper, Layout, Star 
} from "lucide-react";

// 🎯 ১৩টি রাউন্ডের নাম ও আইকন আপডেট করা হলো
const MENU_ITEMS = [
  { id: 1, title: "১. মেগা সিলেকশন (৫০০)", path: "/draw/game-01", icon: Users },
  { id: 2, title: "২. রেড জোন (৪০০)", path: "/draw/game-02", icon: ShieldAlert },
  { id: 3, title: "৩. লাকি হুইল ড্রপ (৩০০)", path: "/draw/game-03", icon: Layout },
  { id: 4, title: "৪. লাকি কার্ড ফ্লিপ (১৫০)", path: "/draw/game-04", icon: Zap },
  { id: 5, title: "৫. লাকি হুইল (৭৫)", path: "/draw/game-05", icon: Target },
  { id: 6, title: "৬. মিস্ট্রি সুটকেস (৫০)", path: "/draw/game-06", icon: Briefcase },
  { id: 7, title: "৭. টিম ব্যাটেল (২৫)", path: "/draw/game-07", icon: Bomb },
  { id: 8, title: "৮. স্নাইপার শ্যুটআউট (২০)", path: "/draw/game-08", icon: Swords },
  { id: 9, title: "৯. গ্লাস ব্রিজ (১০)", path: "/draw/game-09", icon: Sniper },
  { id: 10, title: "১০. মিস্ট্রি ভল্ট (৫)", path: "/draw/game-10", icon: ShieldAlert },
  { id: 11, title: "১১. দ্য ডেথ কার্ড (৪)", path: "/draw/game-11", icon: Trophy },
  { id: 12, title: "১২. দ্য ডেথ কার্ড (২)", path: "/draw/game-12", icon: Skull }, // ১২ নম্বর গেমে ২ জন ফাইনালে যাবে
  { id: 13, title: "১৩. গ্র্যান্ড ফিনালে (Winner)", path: "/draw/game-13", icon: Crown }, // ১৩ নম্বর গেমটিই আসল ফিনালে (game-15 ফোল্ডার ব্যবহার করা হয়েছে)
  { id: 13, title: "১৩. Winner এর তথ্য", path: "/draw/game-14", icon: Crown }, 
];

export default function DrawLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 font-sans overflow-hidden">
      
      {/* =========================================
          বাম পাশের ফিক্সড সাইডবার (Light Theme)
      ========================================= */}
      <aside className="w-[300px] flex flex-col bg-white border-r border-gray-200 shadow-2xl z-50 h-full">
        
        {/* Sidebar Header */}
        <div className="p-5 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
            <h3 className="font-black text-blue-700 tracking-widest uppercase text-lg">ড্র কন্ট্রোল প্যানেল</h3>
            <Link href="/draw" className="text-gray-400 hover:text-red-500 transition bg-white p-2 rounded-full shadow-sm border border-gray-100" title="Back to Welcome Page">
                <Home size={18}/>
            </Link>
        </div>

        {/* 13 Menu Links */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 scrollbar-hide">
          {MENU_ITEMS.map((item) => {
            const isActive = pathname === item.path;
            const Icon = item.icon;

            return (
              <Link key={item.id} href={item.path}>
                <div 
                  className={`w-full p-3 rounded-xl border flex items-center gap-3 transition-all duration-300 cursor-pointer
                  ${isActive 
                      ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-200 scale-105 ml-2' 
                      : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50 hover:text-blue-600 shadow-sm'}`}
                >
                  <div className={`p-2 rounded-lg ${isActive ? 'bg-white/20' : 'bg-gray-100'}`}>
                    <Icon size={16} className={isActive ? "text-white" : "text-gray-400"} />
                  </div>
                  <span className="font-bold text-xs tracking-wide">{item.title}</span>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 bg-gray-100 text-center text-[10px] text-gray-500 font-bold border-t border-gray-200 uppercase tracking-widest leading-none">
            Al Islah <br/> Broadcasting Studio
        </div>
      </aside>

      {/* =========================================
          ডান পাশের মেইন স্ক্রিন
      ========================================= */}
      <main className="flex-1 relative h-full overflow-hidden bg-white">
          {children}
      </main>

    </div>
  );
}