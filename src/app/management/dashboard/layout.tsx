"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation"; 
import { supabase } from "@/lib/supabase"; // Supabase ইম্পোর্ট করা হয়েছে

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  
  const router = useRouter();
  const pathname = usePathname(); 

  // === ১. সেশন ভ্যালিডেশন লজিক (Real-time Security) ===
  const validateSession = async () => {
    const storedUser = JSON.parse(localStorage.getItem("currentUser") || "null");
    
    if (!storedUser) {
        router.push("/login");
        return;
    }

    // স্পেশাল অ্যাকাউন্টস বাইপাস (Minhaj অ্যাকাউন্ট এর জন্য)
    if (storedUser.username === "AC-Minhaj-402") {
        setCurrentUser(storedUser);
        return;
    }

    // ডাটাবেস থেকে লেটেস্ট তথ্য চেক করা
    const { data: dbUser, error } = await supabase
      .from('staff_list')
      .select('*')
      .eq('username', storedUser.username)
      .maybeSingle();

    // যদি ইউজার ডিলিট হয়ে যায়
    if (error || !dbUser) {
      handleLogout();
      alert("Your account has been deactivated or removed.");
      return;
    }

    // যদি রোল পরিবর্তন হয়, লোকাল স্টোরেজ আপডেট করে পেজ রিলোড দেওয়া
    if (dbUser.role !== storedUser.role) {
      localStorage.setItem("currentUser", JSON.stringify(dbUser));
      setCurrentUser(dbUser);
      window.location.reload(); 
      return;
    }

    setCurrentUser(dbUser);
  };

  useEffect(() => {
    validateSession();
  }, [pathname]); // প্রতিবার পেজ চেঞ্জ হলে চেক করবে

  const closeSidebar = () => setIsSidebarOpen(false);

  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    router.push("/login");
  };

  const isActive = (path: string) => pathname === path;
  const isActiveGroup = (path: string) => pathname.startsWith(path);

  // লোডিং স্টেট (যতক্ষণ ইউজার ভেরিফাই না হচ্ছে)
  if (!currentUser) return (
    <div className="h-screen flex items-center justify-center bg-white font-bold text-blue-600 animate-pulse">
        Verifying Session...
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 font-sans flex text-sm overflow-hidden">
      
      {/* Sidebar */}
      <aside 
        className={`fixed inset-y-0 left-0 w-72 bg-white/95 backdrop-blur-xl shadow-2xl border-r border-gray-100 z-50 flex flex-col transition-transform duration-300 ease-in-out transform 
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:static lg:shrink-0 h-screen overflow-y-auto pb-10 scrollbar-hide`}
      >
        <div className="p-6 border-b border-gray-100 h-20 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur z-10">
          <Link href="/" onClick={closeSidebar} className="flex items-center gap-2">
            <Image src="/images/logo.png" alt="Dashboard Logo" width={140} height={50} className="object-contain h-10 w-auto" />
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
            
            <div className="pt-4 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">Core Modules</div>

            {/* Passport Menu */}
            <details className="group/passport" open={isActiveGroup('/management/dashboard/passports') || isActiveGroup('/management/dashboard/interview')}>
                <summary className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none ${isActiveGroup('/management/dashboard/passports') || isActive('/management/dashboard/interview') ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                    <span className="flex items-center gap-3"><span className="text-xl">📚</span> Passports</span>
                    <span className="text-xs transition-transform group-open/passport:rotate-180 text-gray-400">▼</span>
                </summary>
                <div className="pl-4 mt-2 space-y-1">
                    <Link href="/management/dashboard/interview" onClick={closeSidebar}>
                        <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/interview') ? 'border-blue-500 text-blue-600 bg-blue-50/50' : 'border-gray-100 text-gray-500 hover:text-blue-600 hover:border-blue-300'}`}>
                            Interview Schedule
                        </div>
                    </Link>
                    <Link href="/management/dashboard/passports" onClick={closeSidebar}>
                        <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/passports') ? 'border-blue-500 text-blue-600 bg-blue-50/50' : 'border-gray-100 text-gray-500 hover:text-blue-600 hover:border-blue-300'}`}>
                            All Passports
                        </div>
                    </Link>
                    <Link href="/management/dashboard/passports/workflow" onClick={closeSidebar}>
                        <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/passports/workflow') ? 'border-blue-500 text-blue-600 bg-blue-50/50' : 'border-gray-100 text-gray-500 hover:text-blue-600 hover:border-blue-300'}`}>
                            Workflow Status
                        </div>
                    </Link>
                </div>
            </details>

            {/* Leads Menu - Hidden for HR */}
            {currentUser.role !== "HR" && (
                <details className="group/lead" open={isActiveGroup('/management/dashboard/leads')}>
                    <summary className={`px-4 py-3 rounded-xl font-bold flex justify-between items-center cursor-pointer transition select-none ${isActiveGroup('/management/dashboard/leads') ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}>
                        <span className="flex items-center gap-3"><span className="text-xl">📢</span> CRM / Leads</span>
                        <span className="text-xs transition-transform group-open/lead:rotate-180 text-gray-400">▼</span>
                    </summary>
                    <div className="pl-4 mt-2 space-y-1">
                        <Link href="/management/dashboard/leads/fb" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/leads/fb') ? 'border-blue-500 text-blue-600 bg-blue-50/50' : 'border-gray-100 text-gray-500 hover:text-blue-600 hover:border-blue-300'}`}>
                                KSA Leads
                            </div>
                        </Link>
                        <Link href="/management/dashboard/leads/web" onClick={closeSidebar}>
                            <div className={`pl-9 pr-4 py-2 rounded-lg text-sm transition font-medium border-l-2 ${isActive('/management/dashboard/leads/web') ? 'border-blue-500 text-blue-600 bg-blue-50/50' : 'border-gray-100 text-gray-500 hover:text-blue-600 hover:border-blue-300'}`}>
                                Web Inquiries
                            </div>
                        </Link>
                    </div>
                </details>
            )}

            {/* Money Receipt (Special Check) */}
            {(currentUser.username === "AC-Minhaj-402" || currentUser.role === "Admin") && (
                <>
                  <div className="pt-4 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">Finance</div>
                  <Link href="/management/dashboard/money-receipt" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 cursor-pointer transition group ${isActive('/management/dashboard/money-receipt') ? 'bg-green-600 text-white shadow-lg shadow-green-200' : 'text-gray-600 hover:bg-green-50 hover:text-green-700'}`}>
                      <span className="text-xl group-hover:scale-110 transition-transform">💰</span> Money Receipt
                    </div>
                  </Link>
                </>
            )}

            {/* System Settings (Admin Only) */}
            {currentUser.role === "Admin" && (
                <>
                <div className="pt-6 pb-2 text-[10px] font-bold text-gray-400 uppercase tracking-widest pl-4">System Settings</div>
                <Link href="/management/dashboard/staff-list" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 cursor-pointer transition group ${isActive('/management/dashboard/staff-list') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                    <span className="text-xl">👥</span> Staff Management
                    </div>
                </Link>
                <Link href="/management/dashboard/work-categories" onClick={closeSidebar}>
                    <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 cursor-pointer transition group ${isActive('/management/dashboard/work-categories') ? 'bg-gray-800 text-white shadow-lg' : 'text-gray-600 hover:bg-gray-100'}`}>
                    <span className="text-xl">📂</span> Work Categories
                    </div>
                </Link>
                </>
            )}

        </nav>

        <div className="p-4 border-t border-gray-100 sticky bottom-0 bg-white/95 backdrop-blur z-10">
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 py-3 rounded-xl font-bold hover:bg-red-100 transition duration-200">
                <span>🚪</span> Sign Out
            </button>
        </div>
      </aside>

      {/* Mobile Overlay */}
      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/60 z-40 lg:hidden backdrop-blur-sm transition-opacity"></div>}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen w-full transition-all duration-300 bg-gray-50/50">
        
        <header className="bg-white/80 backdrop-blur-md shadow-sm h-20 flex items-center justify-between px-6 sticky top-0 z-30 border-b border-gray-100">
            <div onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="lg:hidden p-2 rounded-lg hover:bg-gray-100 cursor-pointer text-gray-600 transition">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </div>

            <div className="hidden md:block">
                <p className="text-gray-400 text-xs font-bold uppercase tracking-widest">{new Date().toDateString()}</p>
                <h2 className="text-gray-800 font-bold text-lg uppercase leading-none mt-1">
                    Welcome back, {currentUser.name?.split(' ')[0]}!
                </h2>
            </div>
            
            <div className="flex items-center gap-4 lg:gap-6">
                <div className="flex items-center gap-4">
                    <button className="relative p-2 rounded-full hover:bg-gray-100 text-gray-500 transition">
                        <span className="text-xl">🔔</span>
                        <span className="absolute top-1.5 right-1.5 bg-red-500 text-white text-[10px] w-4 h-4 flex items-center justify-center rounded-full animate-pulse ring-2 ring-white">3</span>
                    </button>
                </div>

                <div className="relative">
                    <button 
                        onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                        className="flex items-center gap-3 pl-4 border-l border-gray-200 focus:outline-none group"
                    >
                        <div className="text-right hidden sm:block group-hover:opacity-80 transition">
                            <p className="text-sm font-bold text-gray-800 leading-none">{currentUser.name}</p>
                            <p className="text-[10px] text-blue-600 font-bold mt-1 uppercase tracking-wide bg-blue-50 px-2 py-0.5 rounded-full inline-block">
                                {currentUser.role || "Staff"}
                            </p>
                        </div>
                        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shadow-md group-hover:shadow-lg transition ring-2 ring-transparent group-hover:ring-blue-100">
                            {currentUser.image ? (
                                <img src={currentUser.image} alt="User" className="w-full h-full rounded-full object-cover" />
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
                                <div className="p-4 bg-gray-50 border-b border-gray-100 text-center">
                                    <p className="text-xs font-bold text-gray-400 uppercase">Signed in as</p>
                                    <p className="font-bold text-gray-800 truncate">{currentUser.username}</p>
                                </div>
                                <div className="py-2">
                                    <Link 
                                        href="/management/dashboard/profile" 
                                        onClick={() => setIsProfileMenuOpen(false)}
                                        className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition font-medium"
                                    >
                                        <span>👤</span> My Profile
                                    </Link>
                                    <Link 
                                        href="/management/dashboard"
                                        onClick={() => setIsProfileMenuOpen(false)}
                                        className="flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition font-medium"
                                    >
                                        <span>⚙️</span> Dashboard
                                    </Link>
                                </div>
                                <div className="p-2 border-t border-gray-100 bg-gray-50">
                                    <button 
                                        onClick={handleLogout}
                                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-white bg-red-500 hover:bg-red-600 rounded-lg transition font-bold shadow-sm"
                                    >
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