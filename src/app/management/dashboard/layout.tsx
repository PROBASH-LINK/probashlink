"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation"; 
import { supabase } from "@/lib/supabase";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  
  const router = useRouter();
  const pathname = usePathname(); 

  const validateSession = async () => {
    const storedUser = JSON.parse(localStorage.getItem("currentUser") || "null");
    
    if (!storedUser) {
        router.push("/login");
        return;
    }

    if (storedUser.username === "AI_Admin") {
        setCurrentUser(storedUser);
        return;
    }

    const { data: dbUser, error } = await supabase
      .from('staff_list')
      .select('*')
      .eq('username', storedUser.username)
      .maybeSingle();

    if (error || !dbUser) {
      handleLogout();
      alert("Your account has been deactivated or removed.");
      return;
    }

    setCurrentUser(dbUser);
  };

  useEffect(() => {
    validateSession();
  }, [pathname]);

  useEffect(() => {
    const updateActivity = async () => {
      const session = localStorage.getItem("currentUser");
      if (session) {
        const user = JSON.parse(session);
        if (user.username) {
          await supabase
            .from('staff_list')
            .update({ last_active_at: new Date().toISOString() })
            .eq('username', user.username);
        }
      }
    };

    updateActivity();
    const interval = setInterval(updateActivity, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const closeSidebar = () => setIsSidebarOpen(false);

  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    router.push("/login");
  };

  const isActive = (path: string) => pathname === path;
  const isActiveGroup = (path: string) => pathname.startsWith(path);

  if (!currentUser) return (
    <div className="h-screen flex items-center justify-center bg-white font-bold text-blue-600 animate-pulse">
        Verifying Session...
    </div>
  );

  const isMjalam = 
      (currentUser?.username || '').toLowerCase() === 'mjalam' || 
      (currentUser?.name || '').toLowerCase().includes('mjalam') || 
      (currentUser?.name || '').toLowerCase().includes('jahangir');

  return (
    <div className="min-h-screen bg-gray-50 font-sans flex text-sm overflow-hidden">
      
      <aside 
        className={`fixed inset-y-0 left-0 w-72 bg-white/95 backdrop-blur-xl shadow-2xl border-r border-gray-100 z-50 flex flex-col transition-transform duration-300 ease-in-out transform 
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:static lg:shrink-0 h-screen overflow-y-auto pb-10 scrollbar-hide`}
      >
        <div className="p-6 border-b border-gray-100 h-20 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur z-10">
          <Link href="/" onClick={closeSidebar} className="flex items-center gap-2">
            <Image src="/images/logo.png" alt="Dashboard Logo" width={140} height={50} className="object-contain h-10 w-auto" priority />
          </Link>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-gray-400 hover:text-red-500 transition text-2xl">✕</button>
        </div>

        <nav className="p-4 space-y-1.5 flex-1 mt-2">
            <Link href="/management/dashboard" onClick={closeSidebar}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 cursor-pointer transition-all duration-200 group ${isActive('/management/dashboard') ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-gray-600 hover:bg-blue-50 hover:text-blue-600'}`}>
                    <span className="text-xl group-hover:scale-110 transition-transform">📊</span> 
                    Dashboard
                </div>
            </Link>
            
            <Link href="/management/dashboard/passports" onClick={closeSidebar}>
                <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActive('/management/dashboard/passports') ? 'bg-teal-50 text-teal-700 shadow-sm border border-teal-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                    <span className="flex items-center gap-3"><span className="text-xl">🛂</span> My Passports</span>
                </div>
            </Link>

            {(currentUser.role === "Admin" || currentUser.role === "HR" || currentUser.username === "Shahin" || currentUser.username === "AI_Admin") && (
                <Link href="/management/dashboard/passports/workflow" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/passports/workflow') ? 'bg-blue-50 text-blue-700 shadow-sm border border-blue-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">🧩</span> Workflow Status</span>
                    </div>
                </Link>
            )}
            
            {(currentUser.role !== "Admin" && currentUser.username !== "Shahin" && currentUser.username !== "AI_Admin") && (
                <Link href="/management/dashboard/commissions" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/commissions') ? 'bg-purple-50 text-purple-700 shadow-sm border border-purple-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">💰</span> My Commissions</span>
                    </div>
                </Link>
            )}

            <Link href="/management/dashboard/my-leads" onClick={closeSidebar}>
                <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/my-leads') ? 'bg-orange-50 text-orange-700 shadow-sm border border-orange-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                    <span className="flex items-center gap-3"><span className="text-xl">📢</span> My Leads</span>
                </div>
            </Link>

            <Link href="/management/dashboard/follow-ups" onClick={closeSidebar}>
                <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/follow-ups') ? 'bg-red-50 text-red-700 shadow-sm border border-red-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                    <span className="flex items-center gap-3"><span className="text-xl">⏳</span> Scheduled Follow-ups</span>
                </div>
            </Link>

            {(isMjalam && currentUser?.role !== "Admin" && currentUser?.username !== "Shahin" && currentUser?.username !== "AI_Admin") && (
                <Link href="/management/dashboard/rider-tasks" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/rider-tasks') ? 'bg-orange-50 text-orange-700 shadow-sm border border-orange-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">🛵</span> Rider Settlement</span>
                    </div>
                </Link>
            )}

            {(currentUser.role === "Admin" || currentUser.role === "HR" || currentUser.username === "HR") && (
                <>
                <div className="pt-4 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">Center</div>
                <details className="group/center" open={isActiveGroup('/management/dashboard/medical-center') || isActiveGroup('/management/dashboard/takamol-center') || isActiveGroup('/management/dashboard/bmet-center')}>
                    <summary className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/medical-center') || isActiveGroup('/management/dashboard/takamol-center') || isActiveGroup('/management/dashboard/bmet-center') ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">🏢</span> Work Center</span>
                        <span className="text-xs transition-transform group-open/center:rotate-180 text-gray-400">▼</span>
                    </summary>
                    <div className="pl-4 mt-2 space-y-1">
                        <Link href="/management/dashboard/medical-center" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/medical-center') ? 'border-pink-500 text-pink-700 bg-pink-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-pink-600 hover:border-pink-300'}`}>
                                Medical Center
                            </div>
                        </Link>
                        <Link href="/management/dashboard/takamol-center" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/takamol-center') ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-indigo-600 hover:border-indigo-300'}`}>
                                Takamol Center
                            </div>
                        </Link>
                        <Link href="/management/dashboard/bmet-center" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/bmet-center') ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-indigo-600 hover:border-indigo-300'}`}>
                                BMET Center
                            </div>
                        </Link>
                    </div>
                </details>
                <details className="group/visawork" open={isActiveGroup('/management/dashboard/visa-apply') || isActiveGroup('/management/dashboard/settlement/money-return')}>
                    <summary className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/visa-apply') || isActiveGroup('/management/dashboard/settlement/money-return') ? 'bg-indigo-50 text-indigo-700 shadow-sm border border-indigo-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">✈️</span> Visa Center</span>
                        <span className="text-xs transition-transform group-open/visawork:rotate-180 text-gray-400">▼</span>
                    </summary>
                    <div className="pl-4 mt-2 space-y-1">
                        <Link href="/management/dashboard/visa-apply" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/visa-apply') ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-indigo-600 hover:border-indigo-300'}`}>
                                Visa Center
                            </div>
                        </Link>
                        <Link href="/management/dashboard/settlement/money-return" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/settlement/money-return') ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-indigo-600 hover:border-indigo-300'}`}>
                                Money Return
                            </div>
                        </Link>
                    </div>
                </details>
                </>
            )}

            {(currentUser.role === "Admin" || currentUser.username === "Shahin" || currentUser.username === "AI_Admin") && (
                <>
                <div className="pt-4 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">Finance</div>
                <details className="group/finance" open={isActiveGroup('/management/dashboard/money-receipt') || isActiveGroup('/management/dashboard/expenses') || isActiveGroup('/management/dashboard/commissions') || isActiveGroup('/management/dashboard/rider-tasks')}>
                    <summary className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none ${isActiveGroup('/management/dashboard/money-receipt') || isActiveGroup('/management/dashboard/expenses') || isActiveGroup('/management/dashboard/commissions') || isActiveGroup('/management/dashboard/rider-tasks') ? 'bg-green-50 text-green-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">💰</span> Accounts</span>
                        <span className="text-xs transition-transform group-open/finance:rotate-180 text-gray-400">▼</span>
                    </summary>
                    <div className="pl-4 mt-2 space-y-1">
                        <Link href="/management/dashboard/money-receipt" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/money-receipt') ? 'border-green-500 text-green-700 bg-green-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-green-600 hover:border-green-300'}`}>
                                Money Receipts
                            </div>
                        </Link>
                        <Link href="/management/dashboard/expenses" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/expenses') ? 'border-emerald-500 text-emerald-700 bg-emerald-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-emerald-600 hover:border-emerald-300'}`}>
                                Funds Deposit
                            </div>
                        </Link>
                        <Link href="/management/dashboard/rider-tasks" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActiveGroup('/management/dashboard/rider-tasks') ? 'border-orange-500 text-orange-700 bg-orange-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-orange-600 hover:border-orange-300'}`}>
                                Rider Settlement
                            </div>
                        </Link>
                        <Link href="/management/dashboard/commissions" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActiveGroup('/management/dashboard/commissions') ? 'border-purple-500 text-purple-700 bg-purple-50/50 shadow-sm' : 'border-gray-100 text-gray-500 hover:text-purple-600 hover:border-purple-300'}`}>
                                Staff Commissions
                            </div>
                        </Link>
                    </div>
                </details>

                <details 
                    className="group/due" 
                    open={isActiveGroup('/management/dashboard/ksa-visa-expense') || isActiveGroup('/management/dashboard/ksa-work-expense')}
                >
                    <summary 
                        className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${
                            isActiveGroup('/management/dashboard/ksa-visa-expense') || isActiveGroup('/management/dashboard/ksa-work-expense')
                                ? 'bg-orange-50 text-orange-700 shadow-sm border border-orange-100' 
                                : 'text-gray-600 hover:bg-gray-50'
                        }`}
                    >
                        <span className="flex items-center gap-3">
                            <span className="text-xl">💳</span> Expense Ledger
                        </span>
                        <span className="text-xs transition-transform group-open/due:rotate-180 text-gray-400">▼</span>
                    </summary>

                    <div className="pl-4 mt-2 space-y-1">
                        <Link href="/management/dashboard/ksa-visa-expense" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${
                                isActive('/management/dashboard/ksa-visa-expense') 
                                    ? 'border-orange-500 text-orange-700 bg-orange-50/50 shadow-sm' 
                                    : 'border-gray-100 text-gray-500 hover:text-orange-600 hover:border-orange-300'
                            }`}>
                                KSA Visa Expense
                            </div>
                        </Link>

                        <Link href="/management/dashboard/ksa-work-expense" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${
                                isActive('/management/dashboard/ksa-work-expense') 
                                    ? 'border-indigo-500 text-indigo-700 bg-indigo-50/50 shadow-sm' 
                                    : 'border-gray-100 text-gray-500 hover:text-indigo-600 hover:border-indigo-300'
                            }`}>
                                KSA Work Expense
                            </div>
                        </Link>
                    </div>
                </details>
                </>
            )}
            
            {(currentUser.role === "Admin" || currentUser.username === "AI_Admin") && (
                <>
                <div className="pt-6 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">System Settings</div>
                
                <Link href="/management/dashboard/staff-list" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/staff-list') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">👥</span> Staff List</span>
                    </div>
                </Link>

                <Link href="/management/dashboard/work-categories" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/work-categories') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">⚙️</span> Work Categories</span>
                    </div>
                </Link>
                <Link href="/management/dashboard/whatsapp-chat" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/whatsapp-chat') ? 'bg-emerald-50 text-emerald-700 shadow-sm border border-emerald-100' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">💬</span> WhatsApp Live Chat</span>
                    </div>
                </Link>
                {/* 🚀 Processing Offices */}
                <Link href="/management/dashboard/processing-offices" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/processing-offices') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">🏢</span> Processing Offices</span>
                    </div>
                </Link>
                <Link href="/management/dashboard/takamol-categories" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/takamol-categories') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">💼</span> Takamol Categories</span>
                    </div>
                </Link>
                <Link href="/management/dashboard/reports" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none mt-2 ${isActiveGroup('/management/dashboard/reports') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">📊</span> Activity Reports</span>
                    </div>
                </Link>
                </>
            )}
        </nav>

        <div className="p-4 border-t border-gray-100 sticky bottom-0 bg-white/95 backdrop-blur z-10">
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 py-3 rounded-xl font-bold hover:bg-red-100 transition duration-200 cursor-pointer">
                <span>🚪</span> Sign Out
            </button>
        </div>
      </aside>

      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity"></div>}

      <div className="flex-1 flex flex-col min-h-screen w-full transition-all duration-300 bg-gray-50/50">
        <header className="bg-white/80 backdrop-blur-md shadow-sm h-20 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 border-b border-gray-100 gap-2">
            <div onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="lg:hidden p-2 rounded-lg hover:bg-gray-100 cursor-pointer text-gray-600 transition shrink-0">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </div>
            
            {/* 🚀 সাধারণ সিম্পল হেডার */}
            <div className="flex-1 text-left">
                <p className="text-gray-400 text-xs font-bold uppercase tracking-widest">{new Date().toDateString()}</p>
                <h2 className="text-gray-800 font-bold text-lg uppercase leading-none mt-1">
                    Welcome back, {currentUser.name?.split(' ')[0]}!
                </h2>
            </div>

            <div className="flex items-center shrink-0">
                <div className="relative">
                    <button onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)} className="flex items-center gap-3 pl-4 sm:border-l border-gray-200 focus:outline-none group cursor-pointer">
                        <div className="text-right hidden sm:block group-hover:opacity-80 transition">
                            <p className="text-sm font-bold text-gray-800 leading-none">{currentUser.name}</p>
                            <p className="text-[10px] text-blue-600 font-bold mt-1 uppercase tracking-wide bg-blue-50 px-2 py-0.5 rounded-full inline-block">
                                {currentUser.role}
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-md group-hover:shadow-lg transition ring-2 ring-transparent group-hover:ring-blue-100">
                            {currentUser.image ? (
                                <img src={currentUser.image} alt="User" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg uppercase">
                                    {currentUser.name?.charAt(0)}
                                </div>
                            )}
                        </div>
                    </button>

                    {isProfileMenuOpen && (
                        <>
                            <div onClick={() => setIsProfileMenuOpen(false)} className="fixed inset-0 z-40 cursor-default"></div>
                            <div className="absolute right-0 mt-4 w-56 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden animate-in fade-in slide-in-from-top-4 z-50">
                                <div className="p-4 bg-gray-50 border-b border-gray-100">
                                    <p className="text-xs font-bold text-gray-400 uppercase">Signed in as</p>
                                    <p className="font-bold text-gray-800 truncate">{currentUser.username}</p>
                                </div>
                                <div className="py-2">
                                    <Link href="/management/dashboard/profile" onClick={() => setIsProfileMenuOpen(false)} className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition font-medium">
                                        <span>👤</span> My Profile
                                    </Link>
                                </div>
                                <div className="p-2 border-t border-gray-100 bg-gray-50">
                                    <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-white bg-red-500 hover:bg-red-600 rounded-lg transition font-bold shadow-sm cursor-pointer">
                                        Sign Out
                                    </button>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 w-full max-w-[1920px] mx-auto overflow-x-hidden">
            <div className="animate-in fade-in duration-500 slide-in-from-bottom-4">
                {children}
            </div>
        </main>
      </div>
    </div>
  );
}