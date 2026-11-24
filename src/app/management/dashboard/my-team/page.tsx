// ফাইল পাথ: src/app/management/dashboard/my-team/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import {directorySearch, teamDirectoryFields, teamWhatsAppHref} from '@/lib/operations/legacy-agent-directory';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import { Loader2, Search, MapPin, Phone, User, Users } from "lucide-react";

export default function MyTeamPage() {
  const [currentUser, setCurrentUser] = useState<{role?: string; name?: string; username?: string} | null>(null);
  const [activeTab, setActiveTab] = useState<'remote' | 'agent'>('remote');
  const [teamMembers, setTeamMembers] = useState<{id: number; created_at: string; district: string; full_name: string; phone_number: string; status: string; team_leader: string; whatsapp_number: string}[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Admin Filter States
  const [tlList, setTlList] = useState<string[]>([]);
  const [selectedTL, setSelectedTL] = useState("");

  // এডমিনদের ফিল্টার করার জন্য সব স্টাফের নাম আনা হচ্ছে
  useEffect(() => {
    const fetchTLs = async () => {
       const { data } = await supabase.from('staff_list').select('name');
       if (data) setTlList(data.map(d => d.name));
    }
    fetchTLs();
  }, []);

  const fetchTeam = useCallback((signal?: AbortSignal) => {
    return loadVerifiedProfile('management', {signal}).then(async sessionUser => {
    if (signal?.aborted) return;
    setLoading(true);
    setCurrentUser(sessionUser);

    const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";
    const tableName = activeTab === 'remote' ? 'remote_staff_list' : 'agent_list';

    let query = supabase
      .from(tableName)
      .select(teamDirectoryFields)
      .order('created_at', { ascending: false });

    // 🚀 মেইন লজিক: এডমিন/এইচআর সবার ডাটা দেখবে, স্টাফ শুধু তার নিজের ডাটা দেখবে
    if (!isAdminOrHR) {
        query = query.eq('team_leader', sessionUser.name || sessionUser.username);
    } else if (selectedTL) {
        // এডমিন চাইলে নির্দিষ্ট কোনো স্টাফের টিম ফিল্টার করতে পারবে
        query = query.eq('team_leader', selectedTL);
    }

    const search = directorySearch(['full_name','phone_number','whatsapp_number'], searchTerm);
    if (search) query = query.or(search);

    if (signal) query = query.abortSignal(signal);
    const { data, error } = await query;
    if (signal?.aborted) return;
    if (!error && data) {
      setUnavailable(false);
      setTeamMembers(data);
    } else {
      setUnavailable(true);
      setTeamMembers([]);
    }
    }).catch(() => { if (!signal?.aborted) {setCurrentUser(null); setUnavailable(true); setTeamMembers([]);} }).finally(() => { if (!signal?.aborted) setLoading(false); });
  }, [activeTab, searchTerm, selectedTL]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTeam(controller.signal);
    return () => controller.abort();
  }, [fetchTeam]);

  const isAdminOrHR = currentUser?.role === "Admin" || currentUser?.role === "HR";

  return (
    <div className="w-full min-h-screen bg-surface-gray-50 pb-20 font-sans text-ink-slate-800">

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div>
                <p className="text-ink-cyan-700 text-xs print:text-[10px] uppercase font-black tracking-widest leading-none mb-1.5 flex items-center gap-1">
                    <Users size={12}/> Staff Management
                </p>
                <h1 className="text-2xl font-black text-ink-black tracking-tight">
                    {isAdminOrHR ? "All Teams Overview" : "My Assigned Team"}
                </h1>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                {/* 🚀 এডমিনদের জন্য স্টাফ ফিল্টার ড্রপডাউন */}
                {isAdminOrHR && (
                    <select
                        value={selectedTL}
                        onChange={(e) => setSelectedTL(e.target.value)}
                        className="w-full sm:w-48 bg-surface-white border border-line-gray-200 px-4 py-2.5 rounded-xl text-sm outline-none focus:ring-2 focus:ring-cyan-500 font-bold text-ink-gray-700 cursor-pointer shadow-sm"
                    >
                        <option value="">All Team Leaders</option>
                        {tlList.map(tl => <option key={tl} value={tl}>{tl}</option>)}
                    </select>
                )}

                <div className="relative w-full sm:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
                    <input
                        type="text" value={searchTerm} onChange={(e) => {setLoading(true); setSearchTerm(e.target.value);}}
                        placeholder="Search by name, phone..."
                        className="w-full pl-10 pr-4 py-2.5 bg-surface-gray-100 border-none rounded-xl text-sm outline-none focus:ring-2 focus:ring-cyan-500 font-medium"
                    />
                </div>
            </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">

        {/* Tabs */}
        <div className="flex gap-4 border-b border-line-gray-200 mb-6 overflow-x-auto whitespace-nowrap">
            <button onClick={() => {if(activeTab!=='remote') setLoading(true); setActiveTab('remote'); setSearchTerm("");}} className={`pb-3 px-4 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'remote' ? 'border-cyan-600 text-ink-cyan-600' : 'border-transparent text-ink-gray-600 hover:text-ink-gray-600'}`}>
                💻 Remote Staff <span className="ml-1 text-xs print:text-[10px] bg-surface-slate-100 px-2 py-0.5 rounded-full">{activeTab === 'remote' ? (loading || unavailable ? "" : teamMembers.length) : ""}</span>
            </button>
            <button onClick={() => {if(activeTab!=='agent') setLoading(true); setActiveTab('agent'); setSearchTerm("");}} className={`pb-3 px-4 text-sm font-bold uppercase tracking-wider border-b-2 transition ${activeTab === 'agent' ? 'border-cyan-600 text-ink-cyan-600' : 'border-transparent text-ink-gray-600 hover:text-ink-gray-600'}`}>
                🤝 Official Agent <span className="ml-1 text-xs print:text-[10px] bg-surface-slate-100 px-2 py-0.5 rounded-full">{activeTab === 'agent' ? (loading || unavailable ? "" : teamMembers.length) : ""}</span>
            </button>
        </div>

        {/* Content */}
        {loading ? (
            <div className="flex flex-col items-center justify-center py-20 text-ink-cyan-700">
                <Loader2 className="animate-spin mb-2" size={32} />
                <p className="text-xs font-bold uppercase tracking-widest">Loading Team Data...</p>
            </div>
        ) : teamMembers.length === 0 ? (
            <div className="text-center py-20 bg-surface-white rounded-3xl border border-dashed border-line-gray-200 text-ink-gray-600 font-bold uppercase tracking-widest">
                {unavailable ? 'Team records are unavailable.' : 'No matching team members are visible to your account.'}
            </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {teamMembers.map(member => (
                    <div key={member.id} className="bg-surface-white p-6 rounded-2xl shadow-sm border border-line-gray-100 flex flex-col relative overflow-hidden transition hover:shadow-md">

                        {/* Status Badge */}
                        <div className="absolute top-4 right-4">
                            <span className={`px-2.5 py-1 rounded-md text-xs print:text-[9px] font-black uppercase tracking-widest shadow-sm border ${member.status === 'Approved' ? 'bg-surface-green-50 text-ink-green-700 border-line-green-100' : member.status === 'Rejected' ? 'bg-surface-red-50 text-ink-red-700 border-line-red-100' : 'bg-surface-yellow-50 text-ink-yellow-700 border-line-yellow-100'}`}>
                                {member.status}
                            </span>
                        </div>

                        {/* Name & Date */}
                        <div className="mb-4 pr-16">
                            <h3 className="font-black text-ink-gray-800 uppercase text-lg leading-tight">{member.full_name}</h3>
                            <p className="text-xs print:text-[10px] text-ink-gray-600 font-bold tracking-widest mt-1 uppercase">Joined: {new Date(member.created_at).toLocaleDateString()}</p>
                        </div>

                        {/* Info Section */}
                        <div className="space-y-2 mb-6">
                            <div className="flex items-center gap-2 text-sm font-bold text-ink-gray-600">
                                <Phone size={14} className="text-ink-cyan-700"/>
                                <span>{member.whatsapp_number || member.phone_number}</span>
                            </div>
                            <div className="flex items-center gap-2 text-sm font-bold text-ink-gray-600">
                                <MapPin size={14} className="text-ink-cyan-700"/>
                                <span className="uppercase">{member.district || "N/A"}</span>
                            </div>

                            {/* 🚀 এডমিন হলে স্টাফের নাম শো করবে */}
                            {isAdminOrHR && member.team_leader && (
                                <div className="flex items-center gap-2 text-sm font-bold text-ink-gray-600 mt-2 bg-surface-slate-50 p-2 rounded-lg border border-line-slate-100">
                                    <User size={14} className="text-ink-cyan-700"/>
                                    <span className="uppercase text-xs tracking-wider">TL: <span className="font-black text-ink-slate-800">{member.team_leader}</span></span>
                                </div>
                            )}
                        </div>

                        {/* WhatsApp Action */}
                        <div className="mt-auto border-t border-line-gray-100 pt-4">
                            {teamWhatsAppHref(member.whatsapp_number) && <a href={teamWhatsAppHref(member.whatsapp_number) ?? undefined} target="_blank" rel="noopener noreferrer" className="w-full bg-[#087f5b] hover:bg-[#128C7E] text-white px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest shadow-sm flex items-center justify-center gap-2 transition active:scale-95">
                                Message on WhatsApp
                            </a>}
                        </div>
                    </div>
                ))}
            </div>
        )}
      </div>
    </div>
  );
}
