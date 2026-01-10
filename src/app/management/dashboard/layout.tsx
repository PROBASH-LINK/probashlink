"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  
  const router = useRouter();

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem("currentUser") || "null");
    if (!user) {
        router.push("/management/login");
    } else {
        setCurrentUser(user);
    }
  }, [router]);

  const closeSidebar = () => setIsSidebarOpen(false);

  // === লগআউট ফাংশন ===
  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    router.push("/management/login");
  };

  if (!currentUser) return null;

  return (
    <div className="min-h-screen bg-gray-50 font-sans flex text-sm">
      
      {/* === ১. সাইডবার === */}
      <aside 
        className={`fixed top-0 left-0 h-screen w-64 bg-white shadow-xl border-r border-gray-100 z-50 flex flex-col overflow-y-auto transition-transform duration-300 ease-in-out 
        ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}
      >
        <div className="p-6 border-b flex justify-between items-center h-20">
          <Link href="/" onClick={closeSidebar}>
            <Image src="/images/logo.png" alt="Dashboard Logo" width={140} height={50} className="object-contain h-10 w-auto" />
          </Link>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-gray-500 text-2xl font-bold">✕</button>
        </div>

        <nav className="p-4 space-y-2 flex-1">
          <Link href="/management/dashboard" onClick={closeSidebar}>
            <div className="bg-blue-50 text-blue-600 px-4 py-3 rounded-lg font-bold flex items-center gap-3 cursor-pointer transition hover:bg-blue-100">
              <span className="text-lg">📊</span> Dashboard
            </div>
          </Link>
          
          <details className="group">
            <summary className="px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg cursor-pointer flex justify-between items-center font-medium transition select-none">
              <span className="flex items-center gap-3"><span className="text-lg">📚</span> Passports</span>
              <span className="text-xs transition-transform group-open:rotate-180">▼</span>
            </summary>
            <div className="pl-11 mt-1 space-y-2 border-l-2 border-gray-100 ml-4">
                <Link href="/management/dashboard/interview" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Interview</Link>
                <Link href="/management/dashboard/passports" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Passport List</Link>
                <Link href="/management/dashboard/passports/workflow" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Workflow</Link>
            </div>
          </details>
           {/* LEAD Section */}
              <details className="group mt-2">
                <summary className="px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg cursor-pointer flex justify-between items-center font-medium transition select-none">
                  <span className="flex items-center gap-3"><span className="text-lg">📢</span>Lead</span>
                  <span className="text-xs transition-transform group-open:rotate-180">▼</span>
                </summary>
                <div className="pl-11 mt-1 space-y-2 border-l-2 border-gray-100 ml-4">
                    <Link href="/management/dashboard/leads/web" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Web Lead</Link>
                    <Link href="/management/dashboard/leads/fb" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Fb Lead</Link>
                    <Link href="/management/dashboard/leads/others" onClick={closeSidebar} className="block text-sm text-gray-500 hover:text-blue-600 py-1 transition">Others Lead</Link>
                </div>
              </details>

          {/* Money Receipt (শুধুমাত্র Accounts Admin এর জন্য) */}
          {currentUser.username === "AC-Minhaj-402" && (
              <Link href="/management/dashboard/money-receipt" onClick={closeSidebar}>
                <div className="px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg cursor-pointer font-medium flex items-center gap-3 transition">
                  <span className="text-lg">📄</span> Money Receipt
                </div>
              </Link>
          )}

          {/* System Menu (শুধুমাত্র Admin এর জন্য) */}
          {currentUser.role === "Admin" && (
            <>
              <div className="pt-6 pb-2 text-xs font-bold text-gray-400 uppercase tracking-widest pl-4">System</div>
              <Link href="/management/dashboard/staff-list" onClick={closeSidebar}>
                <div className="px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg cursor-pointer font-medium flex items-center gap-3 transition">
                  <span className="text-lg">📋</span> Staff List
                </div>
              </Link>
              <Link href="/management/dashboard/work-categories" onClick={closeSidebar}>
                <div className="px-4 py-3 text-gray-700 hover:bg-gray-50 rounded-lg cursor-pointer font-medium flex items-center gap-3 transition">
                  <span className="text-lg">📂</span> Work Categories
                </div>
              </Link>
            </>
          )}

        </nav>

        {/* সাইডবার লগআউট বাটন */}
        <div className="p-4 border-t">
            <button onClick={handleLogout} className="w-8 h-8 rounded-full bg-red-100 text-red-600 flex items-center justify-center cursor-pointer hover:bg-red-200 shadow-sm transition" title="Logout">
                ✕
            </button>
        </div>
      </aside>

      {/* মোবাইল ওভারলে */}
      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"></div>}

      {/* === ২. মেইন কন্টেন্ট এরিয়া === */}
      <div className="lg:ml-64 flex flex-col min-h-screen w-full transition-all duration-300">
        
        <header className="bg-white shadow-sm h-16 flex items-center justify-between px-4 lg:px-8 sticky top-0 z-30">
            <div onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="text-gray-500 cursor-pointer text-2xl lg:hidden p-2">☰</div>
            <div className="hidden lg:block text-gray-400 cursor-pointer text-xl">☰</div>
            
            <div className="flex items-center gap-4 lg:gap-6">
                <div className="flex items-center gap-3 lg:gap-4 text-gray-500">
                    <span className="text-xl cursor-pointer hover:text-blue-600 transition">💬</span>
                    <div className="relative cursor-pointer hover:text-blue-600 transition">
                        <span className="text-xl">🔔</span>
                        <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] w-3.5 h-3.5 flex items-center justify-center rounded-full animate-pulse">5</span>
                    </div>
                </div>

                {/* === USER PROFILE DROPDOWN === */}
                <div className="relative">
                    <button 
                        onClick={() => setIsProfileMenuOpen(!isProfileMenuOpen)}
                        className="flex items-center gap-2 lg:gap-3 border-l pl-4 lg:pl-6 border-gray-200 focus:outline-none"
                    >
                        <div className="text-right hidden sm:block">
                            <p className="text-sm font-bold text-gray-800 leading-none">{currentUser.name}</p>
                            <p className="text-[10px] text-green-600 font-semibold mt-1 uppercase">
                                {/* @ts-ignore */}
                                {currentUser.isAccountant ? "Accounts" : currentUser.role || "Admin"}
                            </p>
                        </div>
                        <div className="w-8 h-8 lg:w-10 lg:h-10 rounded-full overflow-hidden border-2 border-green-100 p-0.5 shadow-sm hover:shadow-md transition bg-blue-600 flex items-center justify-center text-white font-bold text-xl uppercase">
                            {currentUser.image ? (
                                <img src={currentUser.image} alt="User" className="w-full h-full rounded-full object-cover" />
                            ) : (
                                <span>{currentUser.name.charAt(0)}</span>
                            )}
                        </div>
                    </button>

                    {/* Dropdown Menu */}
                    {isProfileMenuOpen && (
                        <div className="absolute right-0 mt-3 w-48 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden animate-in fade-in slide-in-from-top-2 z-50">
                            <div className="py-1">
                                <Link 
                                    href="/management/dashboard/profile" 
                                    onClick={() => setIsProfileMenuOpen(false)}
                                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition"
                                >
                                    👤 My Profile
                                </Link>
                                <button 
                                    onClick={handleLogout}
                                    className="w-full text-left block px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition font-bold border-t border-gray-100"
                                >
                                    🚪 Logout
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 overflow-x-hidden w-full">
            {children}
        </main>
      </div>
    </div>
  );
}