"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";

export default function RemoteDashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); 
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
      const session = localStorage.getItem("currentUser");
      if (session) {
          setCurrentUser(JSON.parse(session));
      }
  },[]);

  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    router.push("/remote/login");
  };

  const today = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase();
  const closeSidebar = () => setIsSidebarOpen(false);

  return (
    <div className="flex h-screen bg-[#F8F9FD] font-sans overflow-hidden">
      
      {/* ==========================================
          ১. LEFT SIDEBAR
      ========================================== */}
      <aside 
        className={`fixed inset-y-0 left-0 w-64 bg-white shadow-xl md:shadow-none border-r border-slate-100 z-50 flex flex-col transition-transform duration-300 ease-in-out transform 
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 md:static md:shrink-0 h-screen overflow-y-auto custom-scrollbar`}
      >
        <div className="h-20 flex items-center justify-between px-6 border-b border-slate-50 sticky top-0 bg-white z-10">
          {/* === LOGO === */}
          <Link href="/" onClick={closeSidebar} className="flex items-center gap-2 hover:opacity-80 transition">
            <Image src="/images/logo.png" alt="Dashboard Logo" width={140} height={50} className="object-contain h-10 w-auto" />
          </Link>
          <button onClick={closeSidebar} className="md:hidden text-slate-400 hover:text-red-500 text-2xl">✕</button>
        </div>

        {/* মেনু লিস্ট */}
        <nav className="flex-1 py-6 px-4 space-y-1">
          <SidebarItem href="/remote/dashboard" icon="📊" label="Overview" isActive={pathname === "/remote/dashboard"} onClick={closeSidebar} />
          <SidebarItem href="/remote/dashboard/leads" icon="👥" label="My Leads" isActive={pathname.includes("/leads")} onClick={closeSidebar} />
          <SidebarItem href="/remote/dashboard/interviews" icon="🎤" label="My Schedule" isActive={pathname.includes("/interviews")} onClick={closeSidebar} />
          
          {/* 🚀 নতুন পাসপোর্ট ট্রাকিং বাটন */}
          <SidebarItem href="/remote/dashboard/passport-tracking" icon="🛂" label="Passport Tracking" isActive={pathname.includes("/passport-tracking")} onClick={closeSidebar} />
          
          <SidebarItem href="/remote/dashboard/commissions" icon="💰" label="My Wallet" isActive={pathname.includes("/commissions")} onClick={closeSidebar} />
        </nav>

        <div className="p-4 border-t border-slate-50 sticky bottom-0 bg-white z-10">
          <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 font-bold py-3 rounded-xl hover:bg-red-100 transition text-sm shadow-sm active:scale-95">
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
        
        <header className="h-20 bg-white border-b border-slate-100 flex items-center justify-between px-6 md:px-8 shrink-0 z-30 shadow-sm md:shadow-none">
          <div className="flex items-center gap-4">
            <button onClick={() => setIsSidebarOpen(true)} className="md:hidden p-2 rounded-lg bg-slate-50 text-slate-600 hover:bg-slate-100 transition">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{today}</p>
              <h2 className="text-lg md:text-xl font-black text-slate-800 uppercase tracking-wide">
                  Welcome Back, {currentUser?.name?.split(' ')[0] || "Partner"}!
              </h2>
            </div>
          </div>
          
          {/* === PROFILE DROPDOWN MENU === */}
          <div className="relative">
             <button 
                 onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)} 
                 className="flex items-center gap-3 pl-4 border-l border-slate-100 focus:outline-none group"
             >
                <div className="text-right hidden sm:block group-hover:opacity-80 transition">
                  <p className="text-sm font-bold text-slate-800 leading-none">{currentUser?.name || "Remote Staff"}</p>
                  <p className="text-[10px] font-black text-blue-600 uppercase bg-blue-50 px-2 rounded-full mt-1.5 inline-block tracking-widest">Remote Partner</p>
                </div>
                <div className="w-10 h-10 rounded-full border-2 border-white shadow-md group-hover:shadow-lg transition ring-2 ring-transparent group-hover:ring-blue-100 overflow-hidden bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white font-bold text-lg uppercase">
                  {currentUser?.image ? (
                      <img src={currentUser.image} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                      currentUser?.name ? currentUser.name.charAt(0) : "S"
                  )}
                </div>
             </button>

             {/* Dropdown Content */}
             {isProfileMenuOpen && (
                 <>
                     {/* Transparent backdrop to close dropdown on outside click */}
                     <div onClick={() => setIsProfileMenuOpen(false)} className="fixed inset-0 z-40 cursor-default"></div>
                     
                     <div className="absolute right-0 mt-4 w-56 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden animate-in fade-in slide-in-from-top-4 z-50">
                         <div className="p-4 bg-slate-50 border-b border-slate-100">
                             <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Signed in as</p>
                             <p className="font-bold text-slate-800 truncate">{currentUser?.username || "Partner"}</p>
                         </div>
                         <div className="py-2">
                             <Link 
                                 href="/remote/dashboard/profile" 
                                 onClick={() => setIsProfileMenuOpen(false)}
                                 className="flex items-center gap-3 px-4 py-3 text-sm text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition font-bold"
                             >
                                 <span>👤</span> My Profile
                             </Link>
                         </div>
                         <div className="p-2 border-t border-slate-100 bg-slate-50">
                             <button 
                                 onClick={handleLogout}
                                 className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition font-black uppercase tracking-widest shadow-sm active:scale-95"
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
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-[#F8F9FD] p-6 md:p-8 custom-scrollbar">
          {children}
        </main>
      </div>
    </div>
  );
}

function SidebarItem({ icon, label, isActive, href, onClick }: any) {
  return (
    <Link href={href} onClick={onClick} className="block">
      <div className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition-all ${
        isActive ? "bg-blue-600 text-white shadow-md shadow-blue-200" : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
      }`}>
        <span className="text-lg">{icon}</span>
        <span>{label}</span>
      </div>
    </Link>
  );
}