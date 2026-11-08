"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  Users, Loader2, CheckCircle2, Wallet,
  Briefcase, ArrowRight, MapPin, PlaneTakeoff,
  Clock, BellRing, LogOut, Search, PlusCircle
} from "lucide-react";
import Link from "next/link";
import Swal from "sweetalert2";

export default function AgentDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [candidates, setCandidates] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");

  const [stats, setStats] = useState({
      total: 0,
      processing: 0,
      completed: 0,
      commission: 0
  });

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (!session) {
      router.replace("/login");
      return;
    }
    const user = JSON.parse(session);
    if (user.role !== "Agent") {
        router.replace("/login");
        return;
    }
    setCurrentUser(user);
    fetchAgentData(user.name);
  }, [router]);

  const fetchAgentData = async (agentName: string) => {
    setLoading(true);
    try {
        // 🎯 পাসপোর্ট লিস্ট থেকে এজেন্টের রেফার করা ক্যান্ডিডেটদের আনা হচ্ছে
        // (ধরে নিচ্ছি 'referred_by' কলামে এজেন্টের নাম সেভ থাকে)
        const { data, error } = await supabase
            .from('passport_list')
            .select('id, name, passport_no, category, status, ksa_status, amount')
            .eq('referred_by', agentName)
            .order('id', { ascending: false });

        if (error) throw error;

        if (data) {
            setCandidates(data);

            // Stats Calculation
            const processing = data.filter(d => d.status === 'Active' || d.status === 'Visa Requested').length;
            const completed = data.filter(d => d.status === 'Visa Issued' || d.status === 'Delivered').length;

            // 🎯 ডেমো কমিশন ক্যালকুলেশন (প্রতি ডেলিভারি ফাইলে ধরুন ১০,০০০ টাকা)
            const estCommission = completed * 10000;

            setStats({
                total: data.length,
                processing,
                completed,
                commission: estCommission
            });
        }
    } catch (err) {
        console.error("Error fetching agent data:", err);
    }
    setLoading(false);
  };

  const handleLogout = () => {
    localStorage.removeItem("currentUser");
    router.replace("/login");
  };

  const handleAddCandidate = () => {
      Swal.fire({
          title: 'Add New Candidate',
          text: 'নতুন ক্যান্ডিডেট অ্যাড করতে অনুগ্রহ করে ক্যান্ডিডেটের পাসপোর্ট এবং প্রয়োজনীয় ডকুমেন্টস সরাসরি অফিসে পাঠান অথবা HR এর সাথে যোগাযোগ করুন।',
          icon: 'info',
          confirmButtonColor: '#2563eb',
          confirmButtonText: 'Understood'
      });
  };

  const filteredCandidates = candidates.filter(c =>
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.passport_no.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
      return (
          <div className="min-h-screen flex flex-col items-center justify-center bg-surface-f4f7fb">
              <Loader2 className="w-12 h-12 text-ink-blue-700 animate-spin mb-4"/>
              <p className="text-sm font-bold text-ink-gray-600 uppercase tracking-widest animate-pulse">Loading Agent Portal...</p>
          </div>
      );
  }

  return (
    <div className="min-h-screen bg-surface-f4f7fb font-sans pb-20">

      {/* ================= HEADER ================= */}
      <header className="bg-surface-white sticky top-0 z-30 shadow-sm border-b border-line-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gradient-to-br from-action-blue-600 to-action-cyan-500 rounded-2xl flex items-center justify-center text-white font-black text-xl shadow-lg shadow-line-blue-200">
                      {currentUser?.name?.charAt(0) || "A"}
                  </div>
                  <div>
                      <p className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase tracking-widest leading-none mb-1">Official Agent</p>
                      <h1 className="text-lg md:text-xl font-black text-ink-gray-800 leading-none">{currentUser?.name}</h1>
                  </div>
              </div>

              <div className="flex items-center gap-4">
                  <button onClick={handleAddCandidate} className="hidden md:flex items-center gap-2 bg-surface-blue-50 hover:bg-surface-blue-100 text-ink-blue-700 px-4 py-2 rounded-xl font-bold text-sm transition">
                      <PlusCircle size={18}/> New File
                  </button>
                  <button onClick={handleLogout} className="p-2.5 bg-surface-red-50 text-ink-red-700 hover:bg-surface-red-100 rounded-xl transition" title="Logout">
                      <LogOut size={20}/>
                  </button>
              </div>
          </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

          {/* ================= STATS CARDS ================= */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6 mb-8">
              <div className="bg-surface-white p-5 md:p-6 rounded-3xl shadow-sm border border-line-gray-100 relative overflow-hidden group hover:shadow-md transition">
                  <div className="absolute -right-4 -top-4 w-20 h-20 bg-surface-blue-50 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
                  <div className="relative z-10 flex items-center gap-3 mb-3">
                      <div className="p-2.5 bg-surface-blue-100 text-ink-blue-700 rounded-xl"><Users size={20}/></div>
                      <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-gray-600 uppercase tracking-widest">Total Clients</p>
                  </div>
                  <h3 className="relative z-10 text-3xl md:text-4xl font-black text-ink-gray-800">{stats.total}</h3>
              </div>

              <div className="bg-surface-white p-5 md:p-6 rounded-3xl shadow-sm border border-line-gray-100 relative overflow-hidden group hover:shadow-md transition">
                  <div className="absolute -right-4 -top-4 w-20 h-20 bg-surface-orange-50 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
                  <div className="relative z-10 flex items-center gap-3 mb-3">
                      <div className="p-2.5 bg-surface-orange-100 text-ink-orange-700 rounded-xl"><Clock size={20}/></div>
                      <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-gray-600 uppercase tracking-widest">Processing</p>
                  </div>
                  <h3 className="relative z-10 text-3xl md:text-4xl font-black text-ink-gray-800">{stats.processing}</h3>
              </div>

              <div className="bg-surface-white p-5 md:p-6 rounded-3xl shadow-sm border border-line-gray-100 relative overflow-hidden group hover:shadow-md transition">
                  <div className="absolute -right-4 -top-4 w-20 h-20 bg-surface-green-50 rounded-full group-hover:scale-150 transition-transform duration-500"></div>
                  <div className="relative z-10 flex items-center gap-3 mb-3">
                      <div className="p-2.5 bg-surface-green-100 text-ink-green-700 rounded-xl"><PlaneTakeoff size={20}/></div>
                      <p className="text-xs print:text-[10px] md:text-xs font-black text-ink-gray-600 uppercase tracking-widest">Completed</p>
                  </div>
                  <h3 className="relative z-10 text-3xl md:text-4xl font-black text-ink-gray-800">{stats.completed}</h3>
              </div>

              <div className="bg-gradient-to-br from-blue-900 to-indigo-900 p-5 md:p-6 rounded-3xl shadow-xl shadow-blue-900/20 relative overflow-hidden group">
                  <div className="absolute -right-10 -bottom-10 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
                  <div className="relative z-10 flex items-center gap-3 mb-3">
                      <div className="p-2.5 bg-white/20 text-blue-200 rounded-xl backdrop-blur-sm border border-white/10"><Wallet size={20}/></div>
                      <p className="text-xs print:text-[10px] md:text-xs font-black text-blue-200 uppercase tracking-widest">Est. Commission</p>
                  </div>
                  <h3 className="relative z-10 text-3xl md:text-4xl font-black text-white">{stats.commission.toLocaleString()} <span className="text-xl text-blue-300">৳</span></h3>
              </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

              {/* ================= CANDIDATES LIST ================= */}
              <div className="lg:col-span-2 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
                      <h2 className="text-lg font-black text-ink-gray-800 flex items-center gap-2">
                          <Briefcase className="text-ink-blue-700" size={22}/> My Candidates
                      </h2>
                      <div className="relative w-full sm:w-64">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16}/>
                          <input
                              type="text"
                              value={searchTerm}
                              onChange={(e) => setSearchTerm(e.target.value)}
                              placeholder="Search by name or passport..."
                              className="w-full pl-9 pr-4 py-2.5 bg-surface-white border border-line-gray-200 rounded-xl text-sm font-semibold outline-none focus:border-blue-500 focus:ring-2 focus:ring-line-blue-100 transition"
                          />
                      </div>
                  </div>

                  {filteredCandidates.length === 0 ? (
                      <div className="bg-surface-white rounded-3xl border border-dashed border-line-gray-200 p-12 text-center flex flex-col items-center">
                          <div className="w-16 h-16 bg-surface-gray-50 rounded-full flex items-center justify-center text-gray-300 mb-4"><Users size={32}/></div>
                          <h3 className="text-lg font-bold text-ink-gray-800 mb-1">No candidates found</h3>
                          <p className="text-sm text-ink-gray-500">You haven't referred any candidates yet or no match found.</p>
                          <button onClick={handleAddCandidate} className="mt-6 bg-action-blue-600 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-line-blue-200 active:scale-95 transition">
                              Add First Candidate
                          </button>
                      </div>
                  ) : (
                      <div className="bg-surface-white rounded-3xl shadow-sm border border-line-gray-100 overflow-hidden">
                          <div className="overflow-x-auto">
                              <table className="w-full text-left text-sm whitespace-nowrap">
                                  <thead className="bg-surface-gray-50 text-ink-gray-500 font-black border-b border-line-gray-100 text-xs print:text-[10px] uppercase tracking-widest">
                                      <tr>
                                          <th className="px-6 py-4">Candidate Info</th>
                                          <th className="px-6 py-4">Trade</th>
                                          <th className="px-6 py-4">Current Status</th>
                                      </tr>
                                  </thead>
                                  <tbody className="divide-y divide-line-gray-50">
                                      {filteredCandidates.map((c) => {
                                          const isDone = c.status === 'Delivered' || c.status === 'Visa Issued';
                                          const statusColor = isDone ? 'bg-surface-green-100 text-ink-green-700 border-line-green-200' :
                                                            c.status === 'Visa Requested' ? 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200' :
                                                            'bg-surface-blue-100 text-ink-blue-700 border-line-blue-200';
                                          return (
                                              <tr key={c.id} className="hover:bg-surface-blue-50/30 transition">
                                                  <td className="px-6 py-4">
                                                      <p className="font-black text-ink-gray-800 uppercase text-sm">{c.name}</p>
                                                      <p className="text-xs text-ink-gray-500 font-bold mt-0.5 tracking-wider font-mono">🛂 {c.passport_no}</p>
                                                  </td>
                                                  <td className="px-6 py-4">
                                                      <span className="font-bold text-ink-gray-700 uppercase bg-surface-gray-100 px-2.5 py-1 rounded-lg text-xs border border-line-gray-200">
                                                          {c.category || "N/A"}
                                                      </span>
                                                  </td>
                                                  <td className="px-6 py-4">
                                                      <span className={`inline-block px-2.5 py-1 rounded-lg text-xs print:text-[10px] font-black uppercase tracking-wider border ${statusColor}`}>
                                                          {isDone ? '✅ ' : '⏳ '}{c.status}
                                                      </span>
                                                      {c.ksa_status && (
                                                          <p className="text-xs print:text-[10px] text-ink-gray-500 font-bold mt-1.5 flex items-center gap-1">
                                                              <MapPin size={10} className="text-ink-blue-700"/> KSA: {c.ksa_status}
                                                          </p>
                                                      )}
                                                  </td>
                                              </tr>
                                          );
                                      })}
                                  </tbody>
                              </table>
                          </div>
                      </div>
                  )}
              </div>

              {/* ================= RIGHT SIDEBAR ================= */}
              <div className="space-y-6">

                  {/* Quick Action */}
                  <div className="bg-gradient-to-br from-action-blue-600 to-action-blue-500 rounded-3xl p-6 shadow-lg shadow-line-blue-200 text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                      <h3 className="font-black text-lg mb-2 relative z-10">Have a new client?</h3>
                      <p className="text-blue-100 text-sm mb-5 relative z-10">Quickly refer your clients to us and earn smart commissions.</p>
                      <button onClick={handleAddCandidate} className="w-full bg-surface-white text-ink-blue-700 font-black py-3 rounded-xl shadow-md hover:bg-surface-blue-50 active:scale-95 transition flex justify-center items-center gap-2 relative z-10">
                          <PlusCircle size={18}/> Send Passport to HR
                      </button>
                  </div>

                  {/* Notice Board / Demands */}
                  <div className="bg-surface-white rounded-3xl shadow-sm border border-line-gray-100 p-6">
                      <h3 className="text-sm font-black text-ink-gray-800 uppercase tracking-widest flex items-center gap-2 mb-4 border-b border-line-gray-100 pb-3">
                          <BellRing className="text-ink-orange-700" size={18}/> Latest Demands
                      </h3>

                      <div className="space-y-4">
                          <div className="group cursor-pointer">
                              <p className="text-xs font-bold text-ink-gray-600 mb-1">Saudi Arabia • High Demand</p>
                              <h4 className="font-black text-ink-gray-800 group-hover:text-ink-blue-600 transition text-sm">Block Mason & Plumber Needed</h4>
                              <p className="text-xs text-ink-gray-500 mt-1">Salary: 1200 - 1500 SAR + OT. Age: 22-38.</p>
                          </div>
                          <div className="group cursor-pointer border-t border-dashed border-line-gray-100 pt-4">
                              <p className="text-xs font-bold text-ink-gray-600 mb-1">Dubai • Urgent</p>
                              <h4 className="font-black text-ink-gray-800 group-hover:text-ink-blue-600 transition text-sm">Light Driver (Valid License)</h4>
                              <p className="text-xs text-ink-gray-500 mt-1">Basic: 2000 AED. Must have UAE manual license.</p>
                          </div>
                          <div className="group cursor-pointer border-t border-dashed border-line-gray-100 pt-4">
                              <p className="text-xs font-bold text-ink-gray-600 mb-1">Malaysia • Factory</p>
                              <h4 className="font-black text-ink-gray-800 group-hover:text-ink-blue-600 transition text-sm">General Worker (Plantation)</h4>
                              <p className="text-xs text-ink-gray-500 mt-1">Medical pass candidates are required immediately.</p>
                          </div>
                      </div>

                      <a href="https://chat.whatsapp.com/DhpMkA1IdOS4JDRDH03CUY?mode=gi_t" target="_blank" rel="noopener noreferrer" className="mt-6 w-full py-3 bg-surface-gray-50 hover:bg-surface-gray-100 text-ink-gray-600 rounded-xl text-xs font-black uppercase tracking-widest transition flex items-center justify-center gap-2 border border-line-gray-200">
                          Join WhatsApp for More <ArrowRight size={14}/>
                      </a>
                  </div>

              </div>

          </div>
      </main>
    </div>
  );
}
