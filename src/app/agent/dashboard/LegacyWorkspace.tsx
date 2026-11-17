// ফাইল পাথ: src/app/agent/dashboard/layout.tsx
"use client";
import {legacyDocumentUrl} from '@/lib/documents/legacy-client';

import { loadVerifiedProfile, signOut } from "@/lib/security/browser-session";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";

export default function AgentDashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); 
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{name?:string;username?:string;role?:string;photo?:string;image?:string}|null>(null);

  useEffect(() => {
    let active=true;
    loadVerifiedProfile("agent").then(profile=>{if(active)setCurrentUser(profile);}).catch(()=>router.replace('/login'));
    return ()=>{active=false;};
  },[router]);

  const handleLogout = async () => {
    try { await signOut(); } catch { alert("Sign out could not be verified. Please retry."); }
  };

  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
  const closeSidebar = () => setIsSidebarOpen(false);

  // যদি ইউজার লোড না হয়, তাহলে স্ক্রিনে কিছু দেখাবে না (বা লোডার দেখাতে পারেন)
  if (!currentUser) return null; 

  return (
    <div className="flex h-screen bg-surface-f8f9fd font-sans overflow-hidden">
      
      {/* ==========================================
          ১. LEFT SIDEBAR
      ========================================== */}
      <aside 
        className={`fixed inset-y-0 left-0 w-64 bg-surface-white shadow-xl md:shadow-none border-r border-line-slate-100 z-50 flex flex-col transition-transform duration-300 ease-in-out transform 
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 md:static md:shrink-0 h-screen overflow-y-auto custom-scrollbar`}
      >
        <div className="h-20 flex items-center justify-between px-6 border-b border-line-slate-50 sticky top-0 bg-surface-white z-10">
          {/* === LOGO === */}
          <Link href="/agent/dashboard" onClick={closeSidebar} className="flex items-center gap-2 hover:opacity-80 transition">
            <Image src="/images/logo.png" alt="Dashboard Logo" width={140} height={50} className="object-contain h-10 w-auto" />
          </Link>
          <button onClick={closeSidebar} className="md:hidden text-ink-slate-600 hover:text-ink-red-500 text-2xl">✕</button>
        </div>

        {/* 🎯 মেনু লিস্ট (Agent Specific Menus) */}
        <nav className="flex-1 py-6 px-4 space-y-1">
          <SidebarItem href="/agent/dashboard" icon="📊" label="Overview" isActive={pathname === "/agent/dashboard"} onClick={closeSidebar} />
          <SidebarItem href="/agent/dashboard/passports" icon="🛂" label="My Passports" isActive={pathname.includes("/passports")} onClick={closeSidebar} />
        </nav>

        <div className="p-4 border-t border-line-slate-50 sticky bottom-0 bg-surface-white z-10">
          <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-surface-red-50 text-ink-red-700 font-bold py-3 rounded-xl hover:bg-surface-red-100 transition text-sm shadow-sm active:scale-95">
            <span>🚪</span> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {isSidebarOpen && <div onClick={closeSidebar} className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm transition-opacity"></div>}

      {/* ==========================================
          ২. MAIN CONTENT AREA
      ========================================== */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        
        <header className="h-20 bg-surface-white border-b border-line-slate-100 flex items-center justify-between px-6 md:px-8 shrink-0 z-30 shadow-sm md:shadow-none">
          <div className="flex items-center gap-4">
            <button onClick={() => setIsSidebarOpen(true)} className="md:hidden p-2 rounded-lg bg-surface-slate-50 text-ink-slate-600 hover:bg-surface-slate-100 transition">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div>
              <p className="text-xs print:text-[10px] font-bold text-ink-slate-600 uppercase tracking-widest">{today}</p>
              <h2 className="text-lg md:text-xl font-black text-ink-slate-800 uppercase tracking-wide">
                  Welcome Back, {currentUser?.name?.split(' ')[0] || "Agent"}!
              </h2>
            </div>
          </div>
          
          {/* === PROFILE DROPDOWN MENU === */}
          <div className="relative">
             <button 
                 onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)} 
                 className="flex items-center gap-3 pl-4 border-l border-line-slate-100 focus:outline-none group"
             >
                <div className="text-right hidden sm:block group-hover:opacity-80 transition">
                  <p className="text-sm font-bold text-ink-slate-800 leading-none">{currentUser?.name || "Agent Partner"}</p>
                  <p className="text-xs print:text-[10px] font-black text-ink-emerald-700 uppercase bg-surface-emerald-50 px-2 py-0.5 rounded-full mt-1.5 inline-block tracking-widest border border-line-emerald-100">Official Agent</p>
                </div>
                <div className="w-10 h-10 rounded-full border-2 border-white shadow-md group-hover:shadow-lg transition ring-2 ring-transparent group-hover:ring-line-emerald-100 overflow-hidden bg-gradient-to-br from-action-emerald-500 to-teal-700 flex items-center justify-center text-white font-bold text-lg uppercase shrink-0">
                  {currentUser?.image ? (
                      <img src={legacyDocumentUrl(currentUser.image)} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                      currentUser?.name ? currentUser.name.charAt(0) : "A"
                  )}
                </div>
             </button>

             {/* Dropdown Content */}
             {isProfileMenuOpen && (
                 <>
                     {/* Transparent backdrop to close dropdown on outside click */}
                     <div onClick={() => setIsProfileMenuOpen(false)} className="fixed inset-0 z-40 cursor-default"></div>
                     
                     <div className="absolute right-0 mt-4 w-56 bg-surface-white rounded-2xl shadow-xl border border-line-slate-100 overflow-hidden animate-in fade-in slide-in-from-top-4 z-50">
                         <div className="p-4 bg-surface-slate-50 border-b border-line-slate-100">
                             <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-0.5">Signed in as</p>
                             <p className="font-bold text-ink-slate-800 truncate">{currentUser?.username || "Agent"}</p>
                         </div>
                         <div className="p-2 border-t border-line-slate-100 bg-surface-slate-50">
                             <button 
                                 onClick={handleLogout}
                                 className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-ink-red-700 bg-surface-red-50 hover:bg-surface-red-100 rounded-xl transition font-black uppercase tracking-widest shadow-sm active:scale-95"
                             >
                                 Sign Out
                             </button>
                         </div>
                     </div>
                 </>
             )}
          </div>
        </header>

        {/* Dynamic Page Content */}
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-surface-f8f9fd p-4 md:p-8 custom-scrollbar">
          {children}
        </main>
      </div>
    </div>
  );
}

// 🎯 Sidebar Item Component
function SidebarItem({ icon, label, isActive, href, onClick }: {icon:React.ReactNode;label:string;isActive:boolean;href:string;onClick:()=>void}) {
  return (
    <Link href={href} onClick={onClick} className="block">
      <div className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
        isActive ? "bg-action-emerald-600 text-white shadow-md shadow-line-emerald-200" : "text-ink-slate-500 hover:bg-surface-slate-100 hover:text-ink-slate-800"
      }`}>
        <span className="text-lg">{icon}</span>
        <span>{label}</span>
      </div>
    </Link>
  );
}
