"use client";

import { loadVerifiedProfile, signOut } from "@/lib/security/browser-session";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation"; 

export default function KsaDashboardLayout({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<{name?: string; username?: string; role?: string} | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const router = useRouter();
  const pathname = usePathname();

  // 🚀 Our Services সাব-মেনু একটিভ আছে কিনা চেক করার লজিক
  const isServicesActive = 
    pathname.includes('/kafala-services') ||
    pathname.includes('/visa-services') ||
    pathname.includes('/exit-services') ||
    pathname.includes('/jawazat-services') ||
    pathname.includes('/general-services');

  const [isServicesOpen, setIsServicesOpen] = useState(true);

  useEffect(() => {
    let active=true;
    loadVerifiedProfile("ksa").then(profile=>{if(active)setCurrentUser(profile);}).catch(()=>router.replace('/login'));
    return ()=>{active=false;};
  },[router]);

  const [lastPathname, setLastPathname] = useState(pathname);
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setIsSidebarOpen(false);
  }

  const handleLogout = async () => {
    try { await signOut(); } catch { alert("Sign out could not be verified. Please retry."); }
  };

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + '/');

  if (!currentUser) return <div className="h-screen flex items-center justify-center font-bold text-ink-emerald-600 animate-pulse">Loading Workspace...</div>;

  return (
    <div className="min-h-screen bg-surface-gray-50 flex text-sm font-sans overflow-hidden">
      
      {/* 🚀 Sidebar */}
      <aside className={`fixed inset-y-0 left-0 w-72 bg-surface-white shadow-2xl border-r z-50 flex flex-col transition-transform duration-300 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:static lg:shrink-0 h-screen`}>
        
        {/* 🏢 Logo Header Linked to /ksa with /images/logo.png */}
        <div className="p-4 border-b h-20 flex items-center justify-between">
          <Link href="/ksa" className="flex items-center gap-2.5 group">
            <Image 
              src="/images/logo.png" 
              alt="KSA Portal Logo" 
              width={140} 
              height={45} 
              className="object-contain max-h-12 group-hover:scale-105 transition-transform duration-200" 
              priority
            />
          </Link>
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-ink-gray-600 hover:text-ink-red-500 text-2xl p-1">✕</button>
        </div>

        <nav className="p-4 flex-1 space-y-1.5 overflow-y-auto custom-scrollbar">
            
            {/* 🏠 Dashboard */}
            <Link href="/ksa/dashboard" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${pathname === '/ksa/dashboard' ? 'bg-action-emerald-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-emerald-50 hover:text-ink-emerald-700'}`}>
                    <span className="text-xl">🏠</span> Dashboard
                </div>
            </Link>
            
            {/* 👥 Customer Portal */}
            <Link href="/ksa/dashboard/customer-portal" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/customer-portal') ? 'bg-action-teal-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-teal-50 hover:text-ink-teal-700'}`}>
                    <span className="text-xl">👥</span> Customer Portal
                </div>
            </Link>

            {/* 📞 My Leads */}
            <Link href="/ksa/dashboard/my-leads" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/my-leads') ? 'bg-teal-700 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-teal-50 hover:text-ink-teal-700'}`}>
                    <span className="text-xl">📞</span> My Leads
                </div>
            </Link>

            {/* 🌟 Our Services Dropdown Accordion */}
            <div className="pt-2">
              <button 
                type="button"
                onClick={() => setIsServicesOpen(!isServicesOpen)}
                className={`w-full px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-between transition ${isServicesActive ? 'bg-surface-indigo-50/80 text-ink-indigo-900 border border-line-indigo-100' : 'text-ink-gray-500 hover:bg-surface-gray-50'}`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-base">💼</span>
                  <span>Our Services</span>
                </div>
                <span className={`text-xs transition-transform duration-200 ${isServicesOpen ? 'rotate-180' : ''}`}>
                  ▼
                </span>
              </button>

              {/* Sub-menu Items */}
              {isServicesOpen && (
                <div className="pl-3 mt-1.5 space-y-1 border-l-2 border-line-indigo-100 ml-5 animate-in slide-in-from-top-2 duration-200">
                  
                  {/* 1. Kafala Services */}
                  <Link href="/ksa/dashboard/kafala-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/kafala-services') ? 'bg-action-indigo-600 text-white shadow-sm' : 'text-ink-gray-600 hover:bg-surface-indigo-50 hover:text-ink-indigo-700'}`}>
                          <span className="text-base">🏢</span> Kafala Services
                      </div>
                  </Link>

                  {/* 2. Visa Services */}
                  <Link href="/ksa/dashboard/visa-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/visa-services') ? 'bg-action-purple-600 text-white shadow-sm' : 'text-ink-gray-600 hover:bg-surface-purple-50 hover:text-ink-purple-700'}`}>
                          <span className="text-base">🛂</span> Visa Services
                      </div>
                  </Link>

                  {/* 3. Exit Services */}
                  <Link href="/ksa/dashboard/exit-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/exit-services') ? 'bg-action-orange-600 text-white shadow-sm' : 'text-ink-gray-600 hover:bg-surface-orange-50 hover:text-ink-orange-700'}`}>
                          <span className="text-base">✈️</span> Exit Services
                      </div>
                  </Link>

                  {/* 4. Jawazat Services */}
                  <Link href="/ksa/dashboard/jawazat-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/jawazat-services') ? 'bg-action-blue-600 text-white shadow-sm' : 'text-ink-gray-600 hover:bg-surface-blue-50 hover:text-ink-blue-700'}`}>
                          <span className="text-base">📄</span> Jawazat Services
                      </div>
                  </Link>

                  {/* 5. General Services */}
                  <Link href="/ksa/dashboard/general-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/general-services') ? 'bg-action-emerald-600 text-white shadow-sm' : 'text-ink-gray-600 hover:bg-surface-emerald-50 hover:text-ink-emerald-700'}`}>
                          <span className="text-base">🌐</span> General Services
                      </div>
                  </Link>
                </div>
              )}
            </div>

            {/* 💰 Finance */}
            <div className="pt-3 pb-1 text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest pl-4">Finance</div>

            <Link href="/ksa/dashboard/money-receipts" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/money-receipts') ? 'bg-action-emerald-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-emerald-50 hover:text-ink-emerald-700'}`}>
                    <span className="text-xl">🧾</span> Money Receipts
                </div>
            </Link>

            {/* ⚙️ System Settings */}
            <div className="pt-3 pb-1 text-xs print:text-[10px] font-black text-ink-gray-600 uppercase tracking-widest pl-4">System Settings</div>

            <Link href="/ksa/dashboard/staff-list" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/staff-list') ? 'bg-action-cyan-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-cyan-50 hover:text-ink-cyan-700'}`}>
                    <span className="text-xl">🧑‍💼</span> KSA Staff List
                </div>
            </Link>

            <Link href="/ksa/dashboard/service-categories" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/service-categories') ? 'bg-action-amber-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-amber-50 hover:text-ink-amber-700'}`}>
                    <span className="text-xl">🏷️</span> Service Categories
                </div>
            </Link>

            <Link href="/ksa/dashboard/activity-reports" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/activity-reports') ? 'bg-action-rose-600 text-white shadow-md' : 'text-ink-gray-600 hover:bg-surface-rose-50 hover:text-ink-rose-700'}`}>
                    <span className="text-xl">📊</span> Activity Reports
                </div>
            </Link>
        </nav>

        {/* 🚪 Sign Out */}
        <div className="p-4 border-t">
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-surface-red-50 text-ink-red-700 py-3 rounded-xl font-bold hover:bg-surface-red-100 transition">
                <span>🚪</span> Sign Out
            </button>
        </div>
      </aside>

      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"></div>}

      <div className="flex-1 flex flex-col min-h-screen w-full overflow-y-auto">
        <header className="bg-surface-white/80 backdrop-blur-md shadow-sm h-16 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 border-b border-line-gray-100">
            <div className="flex items-center gap-3">
                <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden p-2 bg-surface-gray-100 rounded-lg text-ink-gray-600">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                </button>
                <h2 className="font-bold text-ink-gray-800 text-lg hidden sm:block">Welcome, {currentUser.name?.split(' ')[0]}!</h2>
            </div>
            <div className="flex items-center gap-3">
                <p className="text-xs print:text-[10px] text-ink-emerald-700 font-black uppercase bg-surface-emerald-50 px-3 py-1.5 rounded-full border border-line-emerald-200">
                    🇸🇦 KSA BRANCH
                </p>
            </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 w-full max-w-[1600px] mx-auto">
            {children}
        </main>
      </div>
    </div>
  );
}