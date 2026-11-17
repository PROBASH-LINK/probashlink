"use client";
import {legacyDocumentUrl} from '@/lib/documents/legacy-client';

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { Loader2 } from "lucide-react";

type AgentApplication = { id: number; full_name: string; agency_name: string; whatsapp_number: string; mobile_number: string; phone_number: string; status: string; created_at: string; team_leader: string; address: string; district: string; division: string; education: string; nid_number: string; nid_back_url: string; nid_front_url: string; photo_url: string; trade_license_url: string; available_hours: string; target_position: string; age: string | number; on_ad: boolean };

export default function AgentApplicationsPage() {
  const[applications, setApplications] = useState<AgentApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  // View Details Modal States
  const [selectedAgent, setSelectedAgent] = useState<AgentApplication | null>(null);

  // === Relation Manager Assignment States ===
  const[teamLeaders, setTeamLeaders] = useState<{name: string; count: number}[]>([]);
  const [selectedLeader, setSelectedLeader] = useState("");

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchTeamLeaders = async () => {
    // মেইন স্টাফ লিস্ট আনা
    const { data: staffData } = await supabase.from('staff_list').select('name');
    // ইতিমধ্যে অ্যাসাইন হওয়া এজেন্টের ডাটা আনা
    const { data: agentData } = await supabase.from('agent_list').select('team_leader').eq('status', 'Approved');

    if (staffData) {
        const leaderCounts = staffData.map(staff => {
            const count = agentData ? agentData.filter(a => a.team_leader === staff.name).length : 0;
            return { name: staff.name, count };
        });
        setTeamLeaders(leaderCounts);
    }
  };

  const fetchApplications = useCallback(async () => {
    setLoading(true);

    // Rejected ডাটা লিস্টে আসবে না
    let query = supabase.from('agent_list').select('*').neq('status', 'Rejected');

    if (searchTerm) {
        query = query.or(`full_name.ilike.%${searchTerm}%,agency_name.ilike.%${searchTerm}%,whatsapp_number.ilike.%${searchTerm}%`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (!error && data) {
        // ডেটা সর্ট করা হচ্ছে (Priority: 1. Approved, 2. Pending)
        const sortedData = data.sort((a, b) => {
            if (a.status === 'Approved' && b.status !== 'Approved') return -1;
            if (a.status !== 'Approved' && b.status === 'Approved') return 1;
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
        setApplications(sortedData);
    }

    // Fetch Main Staffs to assign as Managers
    fetchTeamLeaders();
    setLoading(false);
  },[searchTerm]);


  useEffect(() => {
    const timer = setTimeout(() => {
        fetchApplications();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchApplications]);

  // === Approve Function (With Manager Assignment) ===
  const handleApproveAgent = async (agent: AgentApplication) => {
    if (!selectedLeader) {
        toast.error("Please select a Relation Manager to assign this agent!");
        return;
    }

    if (!confirm(`Are you sure you want to approve ${agent.agency_name || agent.full_name} and assign under ${selectedLeader}?`)) return;

    try {
      const { error } = await supabase
        .from('agent_list')
        .update({ status: 'Approved', team_leader: selectedLeader })
        .eq('id', agent.id);

      if (error) throw error;

      // The trusted Pending -> Approved event queues the Meta notification.
      // Approval does not create an Auth account or grant dashboard access.

      toast.success(`${agent.full_name} Approved & Assigned to ${selectedLeader}!`);
      setSelectedAgent(null);
      setSelectedLeader("");
      fetchApplications();
    } catch (err) {
      toast.error("Error: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    }
  };



  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans relative">
      <Toaster position="top-center" />

      {/* === পেজ হেডার & সার্চ বার === */}
      <div className="mb-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
            <p className="text-xs print:text-[10px] font-black text-ink-blue-500 uppercase tracking-widest mb-1">OFFICIAL AGENTS</p>
            <h1 className="text-2xl md:text-3xl font-black text-ink-slate-800">
                New Agent Applications
            </h1>
        </div>

        <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
            <div className="relative w-full sm:w-64">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-slate-600">🔍</span>
                <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, agency or mobile..."
                    className="w-full pl-10 pr-4 py-3 bg-surface-white border border-line-slate-200 rounded-2xl text-sm font-bold text-ink-slate-700 outline-none focus:ring-4 focus:ring-line-blue-50 focus:border-blue-500 shadow-sm transition-all placeholder:text-ink-slate-600 placeholder:font-medium"
                />
            </div>
            <button
                onClick={fetchApplications}
                className="w-full sm:w-auto bg-slate-800 hover:bg-slate-900 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-line-slate-200 transition active:scale-95 flex items-center justify-center gap-2"
            >
                🔄 Refresh
            </button>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-surface-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-line-slate-100 overflow-hidden w-full">
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-surface-slate-50 text-ink-slate-600 font-black border-b border-line-slate-100 text-xs print:text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Agency & Agent Info</th>
                          <th className="px-6 py-5">Location</th>
                          <th className="px-6 py-5 text-center">Status / Manager</th>
                          <th className="px-6 py-5 text-center">Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-line-slate-50">
                      {loading ? (
                          <tr><td colSpan={5} className="p-10 text-center text-ink-slate-600 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-ink-blue-700 mb-2" /> Loading...</td></tr>
                      ) : applications.length === 0 ? (
                          <tr><td colSpan={5} className="p-10 text-center text-ink-slate-600 font-black tracking-widest uppercase">No applications found.</td></tr>
                      ) : applications.map((item, index) => (
                          <tr key={item.id} className="hover:bg-surface-blue-50/30 transition duration-150">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-ink-slate-800 uppercase">{item.agency_name || "Individual Agent"}</span>
                                      <span className="text-xs font-bold text-ink-slate-500 mt-0.5 uppercase">👤 {item.full_name}</span>
                                      <span className="text-xs font-mono font-bold text-ink-blue-700 mt-1">📱 {item.whatsapp_number}</span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1">
                                      <span className="text-xs font-black text-ink-slate-700 uppercase tracking-wider">
                                          📍 {item.district}, {item.division}
                                      </span>
                                      {item.address && (
                                          <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold truncate max-w-[200px] mt-0.5">
                                              {item.address}
                                          </span>
                                      )}
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  <div className="flex flex-col items-center gap-1.5">
                                      <span className={`inline-flex px-3 py-1 rounded-lg text-xs print:text-[10px] font-black uppercase tracking-widest border shadow-sm ${item.status === 'Approved' ? 'bg-surface-green-50 text-ink-green-600 border-line-green-100' : 'bg-surface-yellow-50 text-ink-yellow-600 border-line-yellow-100'}`}>
                                          {item.status}
                                      </span>
                                      {item.team_leader && (
                                          <span className="text-xs print:text-[9px] font-bold text-ink-slate-500 uppercase tracking-widest bg-surface-slate-100 px-2.5 py-0.5 rounded-md border border-line-slate-200">
                                              Mgr: {item.team_leader}
                                          </span>
                                      )}
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  <button onClick={() => setSelectedAgent(item)} className="bg-surface-blue-50 text-ink-blue-700 hover:bg-action-blue-600 hover:text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition shadow-sm active:scale-95 flex items-center justify-center gap-2 mx-auto">
                                      👁️ View Details
                                  </button>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* ==========================================
          MOBILE CARD VIEW (PREMIUM UI)
      ========================================== */}
      <div className="md:hidden flex flex-col gap-4 mt-2">
          {loading ? (
              <div className="text-center py-20 text-ink-slate-600 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-ink-blue-600" />
                  Loading...
              </div>
          ) : applications.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-surface-white rounded-[2rem] border border-line-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-ink-slate-500 font-black text-sm uppercase tracking-widest">No Applications</p>
              </div>
          ) : applications.map((item) => (
              <div key={item.id} className="bg-surface-white p-6 rounded-[2rem] shadow-lg shadow-line-slate-200/20 border border-line-slate-100 relative flex flex-col gap-4">

                  {/* Top: Status Badge & Date */}
                  <div className="flex justify-between items-start">
                      <div className="flex flex-col gap-1.5">
                          <span className={`w-fit px-2.5 py-1 rounded-md text-xs print:text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.status === 'Approved' ? 'bg-surface-green-50 text-ink-green-700 border-line-green-100' : 'bg-surface-yellow-50 text-ink-yellow-700 border-line-yellow-100'}`}>
                              {item.status}
                          </span>
                          {item.team_leader && (
                              <span className="w-fit text-xs print:text-[8px] font-black text-ink-slate-500 uppercase tracking-widest bg-surface-slate-100 px-2 py-0.5 rounded-md border border-line-slate-200">
                                  Mgr: {item.team_leader}
                              </span>
                          )}
                      </div>
                      <div className="text-xs print:text-[9px] font-black text-ink-slate-600 uppercase tracking-widest bg-surface-slate-50 px-2 py-1 rounded-md border border-line-slate-100">
                          {new Date(item.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                  </div>

                  {/* Middle: Agency & Agent Info */}
                  <div>
                      <h3 className="font-black text-ink-slate-800 uppercase text-lg leading-tight tracking-tight mb-1">
                          {item.agency_name || "Individual Agent"}
                      </h3>
                      <p className="text-sm font-bold text-ink-slate-500 uppercase mb-2">👤 {item.full_name}</p>
                      <p className="text-ink-blue-700 font-mono font-black text-sm">📱 {item.whatsapp_number}</p>
                  </div>

                  {/* Location Info */}
                  <div className="bg-surface-slate-50 p-3.5 rounded-2xl border border-line-slate-100">
                       <span className="text-xs print:text-[9px] font-black text-ink-slate-600 uppercase tracking-widest mb-0.5 block">Location</span>
                       <span className="font-black text-ink-slate-800 text-xs uppercase block">📍 {item.district}, {item.division}</span>
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-1">
                      <button onClick={() => setSelectedAgent(item)} className="w-full bg-surface-blue-50 text-ink-blue-700 hover:bg-action-blue-600 hover:text-white py-3.5 rounded-xl text-center text-xs font-black shadow-sm transition tracking-widest uppercase flex items-center justify-center gap-2">
                          👁️ View Full Details
                      </button>
                  </div>
              </div>
          ))}
      </div>

      {/* ==========================================
          VIEW DETAILS MODAL (Pop-up)
      ========================================== */}
      {selectedAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-surface-white w-full max-w-3xl rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">

                {/* Modal Header */}
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white relative">
                    <span className="font-black uppercase tracking-widest text-xs flex items-center gap-2">
                        🤝 Agent Details
                    </span>
                    <button onClick={() => {setSelectedAgent(null); setSelectedLeader("");}} className="text-white hover:text-ink-red-400 transition text-2xl absolute right-6 top-4">✕</button>
                </div>

                <div className="p-6 md:p-8 max-h-[75vh] overflow-y-auto custom-scrollbar">

                    {/* Basic Info Banner */}
                    <div className="flex flex-col md:flex-row gap-6 items-center md:items-start bg-surface-slate-50 p-6 rounded-3xl border border-line-slate-100 mb-8 relative overflow-hidden">
                        <div className="w-24 h-24 rounded-full bg-surface-slate-200 border-4 border-white shadow-lg overflow-hidden shrink-0 z-10">
                            {selectedAgent.photo_url ? (
                                <img src={legacyDocumentUrl(selectedAgent.photo_url)} alt="Profile" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-3xl font-black text-ink-slate-600">👤</div>
                            )}
                        </div>
                        <div className="text-center md:text-left flex-grow z-10">
                            <h2 className="text-2xl font-black text-ink-slate-800 uppercase leading-none mb-1">
                                {selectedAgent.agency_name || selectedAgent.full_name}
                            </h2>
                            {selectedAgent.agency_name && (
                                <p className="text-sm font-bold text-ink-slate-500 uppercase mb-2">👤 Prop: {selectedAgent.full_name}</p>
                            )}
                            <p className="text-ink-blue-700 font-mono font-bold text-lg">📞 {selectedAgent.whatsapp_number}</p>
                            <p className="text-ink-slate-500 font-bold text-xs mt-1 uppercase tracking-wider bg-surface-white inline-block px-3 py-1 rounded-lg border border-line-slate-200 shadow-sm mt-2">
                                📍 {selectedAgent.district}, {selectedAgent.division}
                            </p>
                        </div>
                        <div className="shrink-0 z-10">
                            <span className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest shadow-sm border ${selectedAgent.status === 'Approved' ? 'bg-surface-green-50 text-ink-green-700 border-line-green-100' : 'bg-surface-yellow-50 text-ink-yellow-700 border-line-yellow-100'}`}>
                                {selectedAgent.status}
                            </span>
                        </div>
                        <div className="absolute right-0 top-0 w-32 h-32 bg-surface-blue-100 rounded-full blur-3xl opacity-50 pointer-events-none"></div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        <InfoCard label="Age" value={`${selectedAgent.age || "-"} Years`} />
                        <InfoCard label="Education" value={selectedAgent.education || "-"} />
                        <InfoCard label="NID Number" value={selectedAgent.nid_number || "-"} />
                        <InfoCard label="Alt Mobile" value={selectedAgent.mobile_number || "-"} />
                    </div>

                    {/* Full Address */}
                    {selectedAgent.address && (
                        <div className="bg-surface-slate-50 p-4 rounded-2xl border border-line-slate-100 mb-8">
                            <span className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-1 block">Full Address</span>
                            <span className="font-bold text-ink-slate-700 text-sm uppercase">{selectedAgent.address}</span>
                        </div>
                    )}

                    {/* Documents Section */}
                    <h3 className="text-sm font-black text-ink-slate-800 uppercase tracking-widest mb-4 border-b border-line-slate-100 pb-2">Uploaded Documents</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                        <div>
                            <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-2">NID Front Side</p>
                            <div className="bg-surface-slate-50 rounded-2xl border border-line-slate-200 overflow-hidden aspect-video flex items-center justify-center">
                                {selectedAgent.nid_front_url ? (
                                    <a href={legacyDocumentUrl(selectedAgent.nid_front_url)} target="_blank" rel="noopener noreferrer">
                                        <img src={legacyDocumentUrl(selectedAgent.nid_front_url)} alt="NID Front" className="w-full h-full object-cover hover:scale-105 transition" />
                                    </a>
                                ) : <span className="text-ink-slate-600 text-xs font-bold uppercase tracking-widest">No Image</span>}
                            </div>
                        </div>
                        <div>
                            <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-2">NID Back Side</p>
                            <div className="bg-surface-slate-50 rounded-2xl border border-line-slate-200 overflow-hidden aspect-video flex items-center justify-center">
                                {selectedAgent.nid_back_url ? (
                                    <a href={legacyDocumentUrl(selectedAgent.nid_back_url)} target="_blank" rel="noopener noreferrer">
                                        <img src={legacyDocumentUrl(selectedAgent.nid_back_url)} alt="NID Back" className="w-full h-full object-cover hover:scale-105 transition" />
                                    </a>
                                ) : <span className="text-ink-slate-600 text-xs font-bold uppercase tracking-widest">No Image</span>}
                            </div>
                        </div>
                        <div>
                            <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-2">Trade License</p>
                            <div className="bg-surface-slate-50 rounded-2xl border border-line-slate-200 overflow-hidden aspect-video flex items-center justify-center">
                                {selectedAgent.trade_license_url ? (
                                    <a href={legacyDocumentUrl(selectedAgent.trade_license_url)} target="_blank" rel="noopener noreferrer" className="w-full h-full">
                                        {selectedAgent.trade_license_url.endsWith('.pdf') ? (
                                            <div className="w-full h-full flex flex-col items-center justify-center bg-surface-blue-50 text-ink-blue-700 hover:bg-surface-blue-100 transition">
                                                <span className="text-3xl mb-1">📄</span>
                                                <span className="text-xs font-bold">View PDF</span>
                                            </div>
                                        ) : (
                                            <img src={legacyDocumentUrl(selectedAgent.trade_license_url)} alt="Trade License" className="w-full h-full object-cover hover:scale-105 transition" />
                                        )}
                                    </a>
                                ) : <span className="text-ink-slate-600 text-xs font-bold uppercase tracking-widest">Optional</span>}
                            </div>
                        </div>
                    </div>

                    {/* === Relation Manager Selection & Actions (Visible only if Pending) === */}
                    {selectedAgent.status === 'Pending' && (
                        <div className="bg-surface-blue-50/50 p-6 rounded-3xl border border-line-blue-100 mt-6">
                            <label className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase tracking-widest mb-2 block">
                                Assign Relation Manager <span className="text-ink-red-700">*</span>
                            </label>

                            <select
                                value={selectedLeader}
                                onChange={(e) => setSelectedLeader(e.target.value)}
                                className="w-full mb-6 bg-surface-white border border-line-blue-200 text-ink-slate-700 p-4 rounded-xl text-sm font-bold outline-none focus:ring-4 focus:ring-line-blue-100 focus:border-blue-500 transition shadow-sm appearance-none"
                            >
                                <option value="">-- Select Manager --</option>
                                {teamLeaders.map((leader, i) => (
                                    <option key={i} value={leader.name}>
                                        {leader.name} ({leader.count} Agents Assigned)
                                    </option>
                                ))}
                            </select>

                            <div className="grid grid-cols-2 gap-4">
                                <button onClick={() => handleApproveAgent(selectedAgent)} className="w-full bg-[#087f5b] hover:bg-[#1DA851] text-white py-4 rounded-xl text-sm font-black shadow-lg shadow-line-green-200 active:scale-95 transition tracking-widest uppercase flex items-center justify-center gap-2">
                                    ✅ Approve Agent
                                </button>

                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
      )}

    </div>
  );
}

// Reusable Info Card Component
function InfoCard({ label, value }: { label: string, value: string }) {
    return (
        <div className="bg-surface-white p-4 rounded-2xl border border-line-slate-100 shadow-sm">
            <span className="text-xs print:text-[9px] font-black text-ink-slate-600 uppercase tracking-widest mb-0.5 block">{label}</span>
            <span className="font-bold text-ink-slate-700 text-xs uppercase truncate block">{value}</span>
        </div>
    );
}
