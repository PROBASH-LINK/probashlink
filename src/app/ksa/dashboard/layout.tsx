"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation"; 

export default function KsaDashboardLayout({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<any>(null);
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
    // 🚀 KSA Portal uses 'ksaUser' session
    const storedUser = localStorage.getItem("ksaUser");
    if (!storedUser) {
        router.push("/ksa/login");
    } else {
        setCurrentUser(JSON.parse(storedUser));
    }
  }, [router]);

  useEffect(() => {
    setIsSidebarOpen(false); 
  }, [pathname]);

  const handleLogout = () => {
    localStorage.removeItem("ksaUser");
    router.push("/ksa/login");
  };

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + '/');

  if (!currentUser) return <div className="h-screen flex items-center justify-center font-bold text-emerald-600 animate-pulse">Loading Workspace...</div>;

  return (
    <div className="min-h-screen bg-gray-50 flex text-sm font-sans overflow-hidden">
      
      {/* 🚀 Sidebar */}
      <aside className={`fixed inset-y-0 left-0 w-72 bg-white shadow-2xl border-r z-50 flex flex-col transition-transform duration-300 ${isSidebarOpen ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0 lg:static lg:shrink-0 h-screen`}>
        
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
          <button onClick={() => setIsSidebarOpen(false)} className="lg:hidden text-gray-400 hover:text-red-500 text-2xl p-1">✕</button>
        </div>

        <nav className="p-4 flex-1 space-y-1.5 overflow-y-auto custom-scrollbar">
            
            {/* 🏠 Dashboard */}
            <Link href="/ksa/dashboard" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${pathname === '/ksa/dashboard' ? 'bg-emerald-600 text-white shadow-md' : 'text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'}`}>
                    <span className="text-xl">🏠</span> Dashboard
                </div>
            </Link>
            
            {/* 👥 Customer Portal */}
            <Link href="/ksa/dashboard/customer-portal" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/customer-portal') ? 'bg-teal-600 text-white shadow-md' : 'text-gray-600 hover:bg-teal-50 hover:text-teal-700'}`}>
                    <span className="text-xl">👥</span> Customer Portal
                </div>
            </Link>

            {/* 📞 My Leads */}
            <Link href="/ksa/dashboard/my-leads" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/my-leads') ? 'bg-teal-700 text-white shadow-md' : 'text-gray-600 hover:bg-teal-50 hover:text-teal-700'}`}>
                    <span className="text-xl">📞</span> My Leads
                </div>
            </Link>

            {/* 🌟 Our Services Dropdown Accordion */}
            <div className="pt-2">
              <button 
                type="button"
                onClick={() => setIsServicesOpen(!isServicesOpen)}
                className={`w-full px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-between transition ${isServicesActive ? 'bg-indigo-50/80 text-indigo-900 border border-indigo-100' : 'text-gray-500 hover:bg-gray-50'}`}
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
                <div className="pl-3 mt-1.5 space-y-1 border-l-2 border-indigo-100 ml-5 animate-in slide-in-from-top-2 duration-200">
                  
                  {/* 1. Kafala Services */}
                  <Link href="/ksa/dashboard/kafala-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/kafala-services') ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-600 hover:bg-indigo-50 hover:text-indigo-700'}`}>
                          <span className="text-base">🏢</span> Kafala Services
                      </div>
                  </Link>

                  {/* 2. Visa Services */}
                  <Link href="/ksa/dashboard/visa-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/visa-services') ? 'bg-purple-600 text-white shadow-sm' : 'text-gray-600 hover:bg-purple-50 hover:text-purple-700'}`}>
                          <span className="text-base">🛂</span> Visa Services
                      </div>
                  </Link>

                  {/* 3. Exit Services */}
                  <Link href="/ksa/dashboard/exit-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/exit-services') ? 'bg-orange-600 text-white shadow-sm' : 'text-gray-600 hover:bg-orange-50 hover:text-orange-700'}`}>
                          <span className="text-base">✈️</span> Exit Services
                      </div>
                  </Link>

                  {/* 4. Jawazat Services */}
                  <Link href="/ksa/dashboard/jawazat-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/jawazat-services') ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 hover:bg-blue-50 hover:text-blue-700'}`}>
                          <span className="text-base">📄</span> Jawazat Services
                      </div>
                  </Link>

                  {/* 5. General Services */}
                  <Link href="/ksa/dashboard/general-services" onClick={() => setIsSidebarOpen(false)}>
                      <div className={`px-3.5 py-2.5 rounded-xl font-bold flex items-center gap-2.5 text-xs transition ${isActive('/ksa/dashboard/general-services') ? 'bg-emerald-600 text-white shadow-sm' : 'text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'}`}>
                          <span className="text-base">🌐</span> General Services
                      </div>
                  </Link>
                </div>
              )}
            </div>

            {/* 💰 Finance */}
            <div className="pt-3 pb-1 text-[10px] font-black text-gray-400 uppercase tracking-widest pl-4">Finance</div>

            <Link href="/ksa/dashboard/money-receipts" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/money-receipts') ? 'bg-emerald-600 text-white shadow-md' : 'text-gray-600 hover:bg-emerald-50 hover:text-emerald-700'}`}>
                    <span className="text-xl">🧾</span> Money Receipts
                </div>
            </Link>

            {/* ⚙️ System Settings */}
            <div className="pt-3 pb-1 text-[10px] font-black text-gray-400 uppercase tracking-widest pl-4">System Settings</div>

            <Link href="/ksa/dashboard/staff-list" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/staff-list') ? 'bg-cyan-600 text-white shadow-md' : 'text-gray-600 hover:bg-cyan-50 hover:text-cyan-700'}`}>
                    <span className="text-xl">🧑‍💼</span> KSA Staff List
                </div>
            </Link>

            <Link href="/ksa/dashboard/service-categories" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/service-categories') ? 'bg-amber-600 text-white shadow-md' : 'text-gray-600 hover:bg-amber-50 hover:text-amber-700'}`}>
                    <span className="text-xl">🏷️</span> Service Categories
                </div>
            </Link>

            <Link href="/ksa/dashboard/activity-reports" onClick={() => setIsSidebarOpen(false)}>
                <div className={`px-4 py-3 rounded-xl font-bold flex items-center gap-3 transition ${isActive('/ksa/dashboard/activity-reports') ? 'bg-rose-600 text-white shadow-md' : 'text-gray-600 hover:bg-rose-50 hover:text-rose-700'}`}>
                    <span className="text-xl">📊</span> Activity Reports
                </div>
            </Link>
        </nav>

        {/* 🚪 Sign Out */}
        <div className="p-4 border-t">
            <button onClick={handleLogout} className="w-full flex items-center justify-center gap-2 bg-red-50 text-red-600 py-3 rounded-xl font-bold hover:bg-red-100 transition">
                <span>🚪</span> Sign Out
            </button>
        </div>
      </aside>

      {isSidebarOpen && <div onClick={() => setIsSidebarOpen(false)} className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm"></div>}

      <div className="flex-1 flex flex-col min-h-screen w-full overflow-y-auto">
        <header className="bg-white/80 backdrop-blur-md shadow-sm h-16 flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30 border-b border-gray-100">
            <div className="flex items-center gap-3">
                <button onClick={() => setIsSidebarOpen(true)} className="lg:hidden p-2 bg-gray-100 rounded-lg text-gray-600">
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                </button>
                <h2 className="font-bold text-gray-800 text-lg hidden sm:block">Welcome, {currentUser.name?.split(' ')[0]}!</h2>
            </div>
            <div className="flex items-center gap-3">
                <p className="text-[10px] text-emerald-600 font-black uppercase bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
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