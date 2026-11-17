// ফাইল পাথ: src/app/management/dashboard/remote-staff/applications/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

type RemoteApplication = { id: number; full_name: string; agency_name: string; whatsapp_number: string; mobile_number: string; phone_number: string; status: string; created_at: string; team_leader: string; address: string; district: string; division: string; education: string; nid_number: string; nid_back_url: string; nid_front_url: string; photo_url: string; trade_license_url: string; available_hours: string; target_position: string; age: string | number; on_ad: boolean };

export default function RemoteApplicationsPage() {
  const[applications, setApplications] = useState<RemoteApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const[searchTerm, setSearchTerm] = useState("");
  
  // View Details Modal States
  const[selectedStaff, setSelectedStaff] = useState<RemoteApplication | null>(null);

  // === Team Leader Assignment States ===
  const[teamLeaders, setTeamLeaders] = useState<{name: string; count: number}[]>([]);
  const[selectedLeader, setSelectedLeader] = useState("");

  // ==========================================
  // ১. LOGIC & DATA FETCHING (Rejected Filtered Out & Custom Sorting)
  // ==========================================
  const fetchTeamLeaders = async () => {
    // মেইন স্টাফ লিস্ট আনা
    const { data: staffData } = await supabase.from('staff_list').select('name');
    // ইতিমধ্যে অ্যাসাইন হওয়া রিমোট স্টাফের ডাটা আনা
    const { data: remoteData } = await supabase.from('remote_staff_list').select('team_leader').eq('status', 'Approved');

    if (staffData) {
        // কার আন্ডারে কতজন আছে তা কাউন্ট করা
        const leaderCounts = staffData.map(staff => {
            const count = remoteData ? remoteData.filter(r => r.team_leader === staff.name).length : 0;
            return { name: staff.name, count };
        });
        setTeamLeaders(leaderCounts);
    }
  };

  const fetchApplications = useCallback(async () => {
    setLoading(true);
    
    // Rejected ডাটা লিস্টে আসবে না
    let query = supabase.from('remote_staff_list').select('*').neq('status', 'Rejected');

    if (searchTerm) {
        query = query.or(`full_name.ilike.%${searchTerm}%,whatsapp_number.ilike.%${searchTerm}%,mobile_number.ilike.%${searchTerm}%`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (!error && data) {
        // ডেটা সর্ট করা হচ্ছে (Priority: 1. Approved & Lead ON, 2. Approved & Lead OFF, 3. Pending)
        const sortedData = data.sort((a, b) => {
            const getPriority = (item: {status: string; on_ad?: boolean}) => {
                if (item.status === 'Approved') {
                    return item.on_ad !== false ? 0 : 1; // 0 = Lead ON, 1 = Lead OFF
                }
                return 2; // 2 = Pending
            };

            const priorityA = getPriority(a);
            const priorityB = getPriority(b);

            if (priorityA !== priorityB) {
                return priorityA - priorityB; // ছোট প্রায়োরিটি নম্বর আগে আসবে
            }

            // প্রায়োরিটি সেম হলে, নতুন আবেদনগুলো আগে দেখাবে
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

        setApplications(sortedData);
    }
    
    // Fetch Main Staffs to assign as Team Leaders
    fetchTeamLeaders();
    setLoading(false);
  },[searchTerm]);


  useEffect(() => {
    const timer = setTimeout(() => {
        fetchApplications();
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchApplications]);

  // === 🚀 ON AD / OFF AD টগল ফাংশন ===
  const toggleAdStatus = async (id: number, currentStatus: boolean) => {
    try {
      const newStatus = currentStatus === false ? true : false;
      
      setApplications(prev => prev.map(s => s.id === id ? { ...s, on_ad: newStatus } : s));

      const { error } = await supabase
        .from('remote_staff_list')
        .update({ on_ad: newStatus })
        .eq('id', id);

      if (error) throw error;
      
      toast.success(`Remote lead distribution turned ${newStatus ? 'ON' : 'OFF'}!`);
    } catch (err) {
      toast.error((err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
      fetchApplications(); 
    }
  };

  // === Approve Function (With Team Leader Assignment) ===
  const handleApproveStaff = async (staff: RemoteApplication) => {
    if (!selectedLeader) {
        toast.error("Please select a Team Leader to assign this staff!");
        return;
    }

    if (!confirm(`Are you sure you want to approve ${staff.full_name} and assign under ${selectedLeader}?`)) return;

    try {
      const { error } = await supabase
        .from('remote_staff_list')
        .update({ status: 'Approved', team_leader: selectedLeader })
        .eq('id', staff.id);

      if (error) throw error;

      // WhatsApp API
      const phoneToSave = staff.whatsapp_number || staff.phone_number || "";
      let cleanPhone = phoneToSave.replace(/\D/g, "");
      if (cleanPhone.startsWith("01")) cleanPhone = "88" + cleanPhone;
      if (!cleanPhone.startsWith("+")) cleanPhone = "+" + cleanPhone;

      const message = `🎉 *অভিনন্দন ${staff.full_name}!*\nAL ISLAH INTERNATIONAL (RL-1628)-এর 'রিমোট স্টাফ' হিসেবে আপনার আবেদনটি সফলভাবে এপ্রুভ (Approve) হয়েছে! 🚀\n\nআপনার টিম লিডার: *${selectedLeader}*\n\nআপনার ড্যাশবোর্ডে লগইন করতে নিচের লিংকে ক্লিক করুন:\n🌐 *লিংক:* https://alislahint.com/remote/login\n\n📲 *লগইন করার নিয়ম:*\n১️⃣ লিংকে প্রবেশ করুন।\n২️⃣ আপনার এই WhatsApp নম্বরটি বক্সে দিন।\n৩️⃣ সাথে সাথে পাওয়া ৪-ডিজিটের OTP কোডটি বসিয়ে লগইন করুন。\n\nকাজ শুরু করার জন্য অনেক শুভকামনা! 💼✨\n\n- *Al Islah Team*`;

      const instanceId = "instance165608";
      const token = "u5vg1nipbiuzwz34";

      if (cleanPhone.length >= 13) {
          fetch(`https://api.ultramsg.com/${instanceId}/messages/chat`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ token: token, to: cleanPhone, body: message })
          }).catch(err => console.error("Welcome WA Notification Error:", err));
      }

      toast.success(`${staff.full_name} Approved & Assigned to ${selectedLeader}!`);
      setSelectedStaff(null);
      setSelectedLeader(""); // reset selection
      fetchApplications();
    } catch (err) {
      toast.error("Error: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    }
  };

  // === Permanent Reject/Delete Function ===
  const handleRejectStaff = async (id: number) => {
    if (!confirm("Are you sure you want to permanently delete this application? This action cannot be undone.")) return;
    
    try {
        const { error } = await supabase.from('remote_staff_list').delete().eq('id', id);
        if (error) throw error;
        
        toast.success("Application Permanently Deleted!");
        setSelectedStaff(null);
        fetchApplications();
    } catch (err) {
        toast.error("Delete Error: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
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
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">REMOTE STAFF MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                New Applications
            </h1>
        </div>
        
        <div className="flex flex-col sm:flex-row w-full lg:w-auto gap-3">
            <div className="relative w-full sm:w-64">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
                <input 
                    type="text" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name or mobile..." 
                    className="w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-2xl text-sm font-bold text-slate-700 outline-none focus:ring-4 focus:ring-blue-50 focus:border-blue-500 shadow-sm transition-all placeholder:text-slate-400 placeholder:font-medium" 
                />
            </div>
            <button 
                onClick={fetchApplications} 
                className="w-full sm:w-auto bg-slate-800 hover:bg-slate-900 text-white px-6 py-3 rounded-2xl text-xs font-black uppercase tracking-widest shadow-lg shadow-slate-200 transition active:scale-95 flex items-center justify-center gap-2"
            >
                🔄 Refresh
            </button>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Applicant Info</th>
                          <th className="px-6 py-5">Education & Location</th>
                          <th className="px-6 py-5 text-center">Status / Team</th>
                          <th className="px-6 py-5 text-center">Lead Assign</th>
                          <th className="px-6 py-5 text-center">Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                      {loading ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" /> Loading...</td></tr>
                      ) : applications.length === 0 ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No applications found.</td></tr>
                      ) : applications.map((item, index) => (
                          <tr key={item.id} className="hover:bg-blue-50/30 transition duration-150">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              
                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-slate-800 uppercase">{item.full_name}</span>
                                      <span className="text-xs font-mono font-bold text-blue-600 mt-0.5">📱 {item.whatsapp_number || item.phone_number}</span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1.5">
                                      <span className="text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-700 px-2.5 py-1 rounded-md border border-blue-100">
                                          🎓 {item.education || "N/A"}
                                      </span>
                                      <span className="text-xs font-bold text-slate-600 uppercase tracking-wider ml-1">
                                          📍 {item.district || "N/A"}
                                      </span>
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  <div className="flex flex-col items-center gap-1">
                                      <span className={`inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border shadow-sm ${item.status === 'Approved' ? 'bg-green-50 text-green-600 border-green-100' : 'bg-yellow-50 text-yellow-600 border-yellow-100'}`}>
                                          {item.status}
                                      </span>
                                      {item.team_leader && (
                                          <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200 mt-1">
                                              Lead: {item.team_leader}
                                          </span>
                                      )}
                                  </div>
                              </td>

                              {/* 🚀 On/Off Ad Toggle (Only visible if Approved) */}
                              <td className="px-6 py-5 text-center">
                                  {item.status === 'Approved' ? (
                                      <div className="flex flex-col items-center gap-1">
                                          <button
                                              onClick={() => toggleAdStatus(item.id, item.on_ad)}
                                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none shadow-inner ${item.on_ad !== false ? 'bg-green-500' : 'bg-slate-300'}`}
                                          >
                                              <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform shadow-sm ${item.on_ad !== false ? 'translate-x-5' : 'translate-x-1'}`} />
                                          </button>
                                          <span className={`text-[8px] font-black uppercase tracking-widest ${item.on_ad !== false ? 'text-green-600' : 'text-slate-400'}`}>
                                              {item.on_ad !== false ? 'ON AD' : 'OFF AD'}
                                          </span>
                                      </div>
                                  ) : (
                                      <span className="text-[10px] text-slate-300 font-bold">-</span>
                                  )}
                              </td>

                              <td className="px-6 py-5 text-center">
                                  <button onClick={() => setSelectedStaff(item)} className="bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition shadow-sm active:scale-95 flex items-center justify-center gap-2 mx-auto">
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
              <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                  Loading...
              </div>
          ) : applications.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Applications</p>
              </div>
          ) : applications.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 relative flex flex-col gap-4">
                  
                  {/* Top: Status Badge & Date */}
                  <div className="flex justify-between items-start">
                      <div className="flex flex-col gap-1.5">
                          <span className={`w-fit px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.status === 'Approved' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'}`}>
                              {item.status}
                          </span>
                          {item.team_leader && (
                              <span className="w-fit text-[8px] font-black text-slate-500 uppercase tracking-widest bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                                  Lead: {item.team_leader}
                              </span>
                          )}
                      </div>
                      <div className="text-[9px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                          {new Date(item.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </div>
                  </div>

                  {/* Middle: Applicant Name & Phone */}
                  <div>
                      <h3 className="font-black text-slate-800 uppercase text-xl leading-tight tracking-tight mb-1">{item.full_name}</h3>
                      <p className="text-blue-600 font-mono font-black text-base">📱 {item.whatsapp_number || item.phone_number}</p>
                  </div>

                  {/* Info Grid: Education & District */}
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                       <div className="flex flex-col">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Education</span>
                           <span className="font-bold text-slate-700 text-xs uppercase truncate pr-2">{item.education || "N/A"}</span>
                       </div>
                       <div className="flex flex-col pl-3 border-l border-slate-200">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Location</span>
                           <span className="font-black text-slate-800 text-xs uppercase">{item.district || "N/A"}</span>
                       </div>
                  </div>

                  {/* 🚀 On/Off Ad Toggle (Mobile View) */}
                  {item.status === 'Approved' && (
                      <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border border-slate-100 mt-1">
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Lead Distribution</span>
                          <div className="flex items-center gap-2">
                              <span className={`text-[10px] font-black uppercase tracking-widest ${item.on_ad !== false ? 'text-green-600' : 'text-slate-400'}`}>
                                  {item.on_ad !== false ? 'ON' : 'OFF'}
                              </span>
                              <button
                                  onClick={() => toggleAdStatus(item.id, item.on_ad)}
                                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shadow-inner ${item.on_ad !== false ? 'bg-green-500' : 'bg-slate-300'}`}
                              >
                                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-sm ${item.on_ad !== false ? 'translate-x-6' : 'translate-x-1'}`} />
                              </button>
                          </div>
                      </div>
                  )}

                  {/* Action Buttons */}
                  <div className="mt-1">
                      <button onClick={() => setSelectedStaff(item)} className="w-full bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white py-3.5 rounded-xl text-center text-xs font-black shadow-sm transition tracking-widest uppercase flex items-center justify-center gap-2">
                          👁️ View Full Details
                      </button>
                  </div>
              </div>
          ))}
      </div>

      {/* ==========================================
          VIEW DETAILS MODAL (Pop-up)
      ========================================== */}
      {selectedStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                
                {/* Modal Header */}
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white relative">
                    <span className="font-black uppercase tracking-widest text-xs">Applicant Details</span>
                    <button onClick={() => {setSelectedStaff(null); setSelectedLeader("");}} className="text-white hover:text-red-400 transition text-2xl absolute right-6 top-4">✕</button>
                </div>

                <div className="p-6 md:p-8 max-h-[70vh] overflow-y-auto custom-scrollbar">
                    
                    {/* Basic Info Banner */}
                    <div className="flex flex-col md:flex-row gap-6 items-center md:items-start bg-slate-50 p-6 rounded-3xl border border-slate-100 mb-8">
                        <div className="w-24 h-24 rounded-full bg-slate-200 border-4 border-white shadow-lg overflow-hidden shrink-0">
                            {selectedStaff.photo_url ? (
                                <img src={selectedStaff.photo_url} alt="Profile" className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full flex items-center justify-center text-3xl font-black text-slate-400">👤</div>
                            )}
                        </div>
                        <div className="text-center md:text-left flex-grow">
                            <h2 className="text-2xl font-black text-slate-800 uppercase">{selectedStaff.full_name}</h2>
                            <p className="text-blue-600 font-mono font-bold text-lg mt-1">📞 {selectedStaff.whatsapp_number}</p>
                            <p className="text-slate-500 font-bold text-sm mt-1 uppercase tracking-wider">📍 {selectedStaff.district}, {selectedStaff.division}</p>
                        </div>
                        <div className="shrink-0">
                            <span className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest shadow-sm border ${selectedStaff.status === 'Approved' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'}`}>
                                {selectedStaff.status}
                            </span>
                        </div>
                    </div>

                    {/* Details Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
                        <InfoCard label="Age" value={`${selectedStaff.age || "-"} Years`} />
                        <InfoCard label="Education" value={selectedStaff.education || "-"} />
                        <InfoCard label="NID Number" value={selectedStaff.nid_number || "-"} />
                        <InfoCard label="Alt Mobile" value={selectedStaff.mobile_number || "-"} />
                        <InfoCard label="Target Position" value={selectedStaff.target_position || "-"} />
                        <InfoCard label="Available Hours" value={selectedStaff.available_hours || "-"} />
                    </div>

                    {/* Documents Section */}
                    <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-4 border-b border-slate-100 pb-2">Uploaded Documents</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
                        <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">NID Front Side</p>
                            <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden aspect-video flex items-center justify-center">
                                {selectedStaff.nid_front_url ? (
                                    <a href={selectedStaff.nid_front_url} target="_blank" rel="noopener noreferrer">
                                        <img src={selectedStaff.nid_front_url} alt="NID Front" className="w-full h-full object-cover hover:scale-105 transition" />
                                    </a>
                                ) : <span className="text-slate-400 text-xs font-bold uppercase tracking-widest">No Image</span>}
                            </div>
                        </div>
                        <div>
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">NID Back Side</p>
                            <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden aspect-video flex items-center justify-center">
                                {selectedStaff.nid_back_url ? (
                                    <a href={selectedStaff.nid_back_url} target="_blank" rel="noopener noreferrer">
                                        <img src={selectedStaff.nid_back_url} alt="NID Back" className="w-full h-full object-cover hover:scale-105 transition" />
                                    </a>
                                ) : <span className="text-slate-400 text-xs font-bold uppercase tracking-widest">No Image</span>}
                            </div>
                        </div>
                    </div>

                    {/* === Actions Section === */}
                    <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 mt-6 pt-6">
                        {selectedStaff.status === 'Pending' && (
                            <>
                                <label className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-2 block">
                                    Assign Team Leader (Max 30 per Leader) <span className="text-red-500">*</span>
                                </label>
                                
                                <select 
                                    value={selectedLeader} 
                                    onChange={(e) => setSelectedLeader(e.target.value)}
                                    className="w-full mb-6 bg-white border border-slate-300 text-slate-700 p-3 rounded-xl text-sm font-bold outline-none focus:ring-4 focus:ring-blue-50 focus:border-blue-500 transition shadow-sm appearance-none"
                                >
                                    <option value="">-- Select Team Leader --</option>
                                    {teamLeaders.map((leader, i) => (
                                        <option key={i} value={leader.name} disabled={leader.count >= 30}>
                                            {leader.name} ({leader.count}/30 Assigned) {leader.count >= 30 ? "⛔ Full" : ""}
                                        </option>
                                    ))}
                                </select>
                            </>
                        )}

                        <div className={`grid ${selectedStaff.status === 'Pending' ? 'grid-cols-2' : 'grid-cols-1'} gap-4`}>
                            {selectedStaff.status === 'Pending' && (
                                <button onClick={() => handleApproveStaff(selectedStaff)} className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white py-4 rounded-xl text-sm font-black shadow-lg shadow-green-200 active:scale-95 transition tracking-widest uppercase flex items-center justify-center gap-2">
                                    ✅ Approve Staff
                                </button>
                            )}
                            <button onClick={() => handleRejectStaff(selectedStaff.id)} className="w-full bg-red-50 hover:bg-red-600 hover:text-white text-red-600 border border-red-100 py-4 rounded-xl text-sm font-black active:scale-95 transition tracking-widest uppercase flex items-center justify-center gap-2">
                                🗑️ {selectedStaff.status === 'Approved' ? "Delete Application" : "Delete (Reject)"}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      )}

    </div>
  );
}

// Reusable Info Card Component for Modal
function InfoCard({ label, value }: { label: string, value: string }) {
    return (
        <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5 block">{label}</span>
            <span className="font-bold text-slate-700 text-xs uppercase">{value}</span>
        </div>
    );
}