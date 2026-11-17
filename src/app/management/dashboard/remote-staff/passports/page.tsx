// ফাইল পাথ: src/app/management/dashboard/hq-passports/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import type {InterviewCandidate} from '../remote-types';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2, Edit3, X, Save, Calendar } from "lucide-react"; 

const getTwoDaysLater = () => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export default function RemotePassportsPage() {
  const [candidates, setCandidates] = useState<InterviewCandidate[]>([]);
  const [workCategories, setWorkCategories] = useState<{country: string; trade: string; rate: string | number}[]>([]);
  const [allRemoteStaffs, setAllRemoteStaffs] = useState<{full_name: string; team_leader: string}[]>([]);
  const [loading, setLoading] = useState(true);

  // === Edit Modal States ===
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editData, setEditData] = useState<InterviewCandidate | null>(null);
  const [saving, setSaving] = useState(false);

  // === Add Schedule States (Admin) ===
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newCountry, setNewCountry] = useState("Saudi Arabia");
  const [newJob, setNewJob] = useState("");
  const [selectedTeamLeader, setSelectedTeamLeader] = useState(""); 
  const [selectedAgent, setSelectedAgent] = useState("");
  const [appointmentDate, setAppointmentDate] = useState(getTwoDaysLater());

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchData = useCallback(() => {
    return loadVerifiedProfile('management').then(async sessionUser => {
        setLoading(true);
        const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";
        const sessionUserName = sessionUser.name || sessionUser.username; 

        const { data: catData } = await supabase.from('work_categories').select('*');
        if (catData) setWorkCategories(catData);

        let staffQuery = supabase.from('remote_staff_list').select('full_name, team_leader').eq('status', 'Approved');
        
        if (!isAdminOrHR) {
            staffQuery = staffQuery.eq('team_leader', sessionUserName);
        }

        const { data: remoteStaffs } = await staffQuery;
        
        const staffMap: Record<string, string> = {};
        const staffNames: string[] =[];
        
        if (remoteStaffs) {
            setAllRemoteStaffs(remoteStaffs);
            remoteStaffs.forEach(s => {
                staffNames.push(s.full_name);
                staffMap[s.full_name] = s.team_leader;
            });
        }

        if (isAdminOrHR || staffNames.length > 0) {
            let query = supabase
              .from('interview_list')
              .select('*')
              .in('result',['Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared']) 
              .order('id', { ascending: false });

            if (!isAdminOrHR) {
                query = query.in('staff_ref', staffNames);
            }

            const { data, error } = await query;
            if (!error && data) {
                const enrichedData = data.map(item => ({
                    ...item,
                    team_leader: staffMap[item.staff_ref] || "Admin/HQ"
                }));
                setCandidates(enrichedData);
            }
        } else {
            setCandidates([]); 
        }
    }).catch((error: unknown) => {
        console.error("Fetch Error:", error);
    }).finally(() => { setLoading(false); });
  },[]);

  useEffect(() => {
    fetchData();
  },[fetchData]);

  // ==========================================
  // 🎯 ADMIN ADD NEW SCHEDULE LOGIC
  // ==========================================
  const handleNewCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const country = e.target.value;
    setNewCountry(country);
    const trades = workCategories.filter(c => c.country === country);
    setNewJob(trades.length > 0 ? trades[0].trade : "");
  };

  const handleAddNewSchedule = async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setSaving(true);
      const form = e.currentTarget;

      const newData = {
          name: (form.elements.namedItem('name') as HTMLInputElement).value, 
          mobile: (form.elements.namedItem('mobile') as HTMLInputElement).value, 
          passport: (form.elements.namedItem('passport') as HTMLInputElement).value, 
          country: newCountry, 
          job: newJob, 
          staff_ref: selectedAgent, 
          appointment_date: appointmentDate, 
          appointment_time: "10:00 AM", 
          result: "Sent to HQ"
      };
      
      const { data, error } = await supabase.from('interview_list').insert([newData]);
      
      if (!error) { 
          toast.success("✅ Schedule Added & Sent to HQ!");
          setIsAddModalOpen(false); 
          fetchData();
      } else { 
          toast.error("Error: " + error?.message); 
      }
      setSaving(false);
  };


  // === Edit Data Functions ===
  const handleOpenEdit = (candidate: InterviewCandidate) => {
      setEditData({ ...candidate });
      setIsEditModalOpen(true);
  };

  const handleUpdateCandidate = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!editData) return;
      setSaving(true);
      try {
          const { error } = await supabase
              .from('interview_list')
              .update({
                  name: editData.name,
                  passport: editData.passport,
                  mobile: editData.mobile,
                  job: editData.job,
                  country: editData.country
              })
              .eq('id', editData.id);

          if (error) throw error;

          toast.success("✅ Candidate Info Updated Successfully!");
          setIsEditModalOpen(false);
          fetchData(); 
      } catch (err) {
          toast.error("Update Failed: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
      }
      setSaving(false);
  };

  // ==========================================
  // 🎯 MARK AS FIT & SEND WHATSAPP MESSAGE
  // ==========================================
  const handleMarkAsFit = async (candidate: InterviewCandidate) => {
    if (!confirm(`Mark ${candidate.name} as Medical Fit?\n\nThis will unlock ৳3000 commission for ${candidate.staff_ref} and notify them.`)) return;

    try {
        const { error: updateError } = await supabase
            .from('interview_list')
            .update({ result: 'PASSED' })
            .eq('id', candidate.id);
            
        if (updateError) throw new Error("Failed to update interview status.");

        const targetStaffName = candidate.team_leader; 

        let jobRate = 0;
        if (candidate.country && candidate.job) {
            const { data: categoryData } = await supabase
                .from('work_categories')
                .select('rate')
                .eq('country', candidate.country)
                .eq('trade', candidate.job)
                .maybeSingle();

            if (categoryData && categoryData.rate) {
                jobRate = parseFloat(categoryData.rate) || 0;
            }
        }

        const dbPassportData = {
            unique_id: Math.floor(1000 + Math.random() * 9000).toString(),
            name: candidate.name,
            passport_no: candidate.passport || `NOPASS-${Math.floor(Math.random() * 9999)}`,
            mobile: candidate.mobile,
            category: candidate.job,
            staff: targetStaffName, 
            date: new Date().toISOString().split('T')[0],
            amount: jobRate, 
            paid: 0, 
            due: jobRate,   
            status: "Active",
            medical_status: "FIT"
        };
        
        const { data: existing } = await supabase
            .from('passport_list')
            .select('passport_no')
            .eq('passport_no', candidate.passport)
            .maybeSingle();

        if (!existing || !candidate.passport) {
            const { error: insertError } = await supabase.from('passport_list').insert([dbPassportData]);
            if (insertError) throw new Error("Failed to insert into Passport List: " + insertError.message);
        }
        
        toast.success(`✅ Marked as Medical Fit! Passport assigned to ${targetStaffName}.`);
        fetchData();

        // 📲 🚀 Send WhatsApp to Remote Staff
        try {
            // রিমোট স্টাফের ডেটা ফেচ করা হচ্ছে
            const { data: remoteStaffData } = await supabase
                .from('remote_staff_list')
                .select('whatsapp_number')
                .ilike('full_name', candidate.staff_ref)
                .maybeSingle();

            if (remoteStaffData && remoteStaffData.whatsapp_number) {
                let sPhone = remoteStaffData.whatsapp_number.replace(/\D/g, '');
                if (sPhone.length === 11 && sPhone.startsWith("01")) sPhone = "88" + sPhone;
                const formattedPhone = sPhone.startsWith('+') ? sPhone : `+${sPhone}`;

                // মেসেজের ফরম্যাট (বাংলায়)
                const msg = `🏥 *মেডিকেল ফিট স্ট্যাটাস!*\n\nহ্যালো ${candidate.staff_ref},\nআপনার ক্যান্ডিডেট *${candidate.name}* (PP: ${candidate.passport || 'N/A'})-কে মেডিকেল ফিট হিসেবে মার্ক করা হয়েছে। ✅\n\nআপনার *৳৩,০০০* কমিশন আনলক হয়েছে এবং ড্যাশবোর্ডে যোগ হয়েছে।\n\n- *AL ISLAH INT. HQ*`;

                const instanceId = 'instance165608';
                const token = 'u5vg1nipbiuzwz34';
                const apiUrl = `https://api.ultramsg.com/${instanceId}/messages/chat`;

                const params = new URLSearchParams();
                params.append('token', token);
                params.append('to', formattedPhone);
                params.append('body', msg);

                const waRes = await fetch(apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    body: params.toString()
                });

                const waData = await waRes.json();
                if (waData.sent) {
                    toast.success("✅ WA Notification Sent to Remote Staff!");
                } else {
                    console.error("WA Not sent:", waData);
                    toast.error("⚠️ Failed to send WhatsApp message to Remote Staff.");
                }
            } else {
                console.warn("Remote staff whatsapp number not found.");
                toast.error("⚠️ WhatsApp Error: Remote Staff's Number Not Found!");
            }
        } catch (err) {
            console.error("WA Notification Failed", err);
        }

    } catch (err) {
        toast.error("Error: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    }
  };

  const uniqueCountries = Array.from(new Set(workCategories.map(c => c.country)));
  const availableTradesEdit = workCategories.filter(c => c.country === editData?.country).map(c => c.trade);
  
  const uniqueTeamLeaders = Array.from(new Set(allRemoteStaffs.map(s => s.team_leader).filter(Boolean)));

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">HQ OPERATIONS</p>
            <h1 className="text-2xl md:text-3xl font-black text-black">
                HQ Handover & Passports
            </h1>
        </div>
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
            <button 
                onClick={fetchData} 
                className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2"
            >
                🔄 Refresh Data
            </button>
            <button 
                onClick={() => { 
                    setIsAddModalOpen(true); 
                    setAppointmentDate(getTwoDaysLater()); 
                    setSelectedTeamLeader("");
                    setSelectedAgent("");
                }} 
                className="w-full md:w-auto bg-blue-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition active:scale-95 flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
            >
                <span>📅</span> Add Schedule
            </button>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
          <div className="p-6 border-b border-slate-50 bg-slate-50/50">
              <h2 className="text-sm font-black text-black uppercase tracking-widest">Candidates Arrived at HQ</h2>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Candidate Info</th>
                          <th className="px-6 py-5">Job & Destination</th>
                          <th className="px-6 py-5">Referred By</th>
                          <th className="px-6 py-5 text-center">HQ Status</th>
                          <th className="px-6 py-5 text-center">Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                      {loading ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" /> Loading...</td></tr>
                      ) : candidates.length === 0 ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No candidates sent to HQ yet.</td></tr>
                      ) : candidates.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150 group">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              
                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-black uppercase">{item.name}</span>
                                      <span className="text-xs font-mono font-black text-blue-600 mt-0.5">🛂 {item.passport}</span>
                                      <span className="text-[10px] font-bold text-slate-400 mt-0.5">📱 {item.mobile}</span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1.5">
                                      <span className="font-black text-slate-700 uppercase">{item.job}</span>
                                      <span className="text-[10px] font-black uppercase tracking-widest bg-slate-100 text-slate-500 px-2.5 py-1 rounded-md border border-slate-200">
                                          {item.country}
                                      </span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col gap-1.5 items-start">
                                      <span className="text-[10px] font-black uppercase text-indigo-600 tracking-widest">
                                          👑 TL: {item.team_leader}
                                      </span>
                                      <span className="inline-flex px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-widest bg-purple-50 text-purple-700 border border-purple-100 shadow-sm">
                                          💻 AG: {item.staff_ref}
                                      </span>
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  {item.result === 'Sent to HQ' && <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-orange-50 text-orange-600 border border-orange-100">⏳ Processing</span>}
                                  {item.result === 'PASSED' && <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-green-50 text-green-600 border border-green-100">🏥 Medical Fit</span>}
                                  {(item.result === 'Withdraw Requested' || item.result === 'Commission Cleared') && <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-600 border border-blue-100">💸 Commissioned</span>}
                              </td>

                              <td className="px-6 py-5 text-center">
                                  <div className="flex items-center justify-center gap-2">
                                      <button 
                                          onClick={() => handleOpenEdit(item)}
                                          className="p-2.5 bg-white text-slate-400 hover:text-blue-600 rounded-xl border border-slate-200 shadow-sm hover:bg-blue-50 transition transform hover:scale-105"
                                          title="Edit Candidate Info"
                                      >
                                          <Edit3 size={16}/>
                                      </button>

                                      {item.result === 'Sent to HQ' ? (
                                          <button 
                                              onClick={() => handleMarkAsFit(item)} 
                                              className="bg-[#25D366] hover:bg-[#1DA851] text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center justify-center gap-1.5"
                                          >
                                              <span>✅</span> Mark Fit
                                          </button>
                                      ) : (
                                          <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest bg-slate-50 px-3 py-2.5 rounded-xl border border-slate-100">
                                              ✓ Processed
                                          </span>
                                      )}
                                  </div>
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* ==========================================
          MOBILE CARD VIEW
      ========================================== */}
      <div className="md:hidden flex flex-col gap-4 mt-4">
          {loading ? (
              <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                  Loading...
              </div>
          ) : candidates.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No HQ Handovers Yet</p>
              </div>
          ) : candidates.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 relative flex flex-col gap-4">
                  
                  <div className="flex justify-between items-start border-b border-slate-50 pb-3">
                      <div>
                          {item.result === 'Sent to HQ' && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-orange-50 text-orange-600 border-orange-100">⏳ HQ Processing</span>}
                          {item.result === 'PASSED' && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-green-50 text-green-600 border-green-100">🏥 Medical Fit</span>}
                          {(item.result === 'Withdraw Requested' || item.result === 'Commission Cleared') && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-blue-50 text-blue-600 border-blue-100">💸 Commissioned</span>}
                      </div>
                      <div className="text-right">
                          <p className="text-[9px] font-black text-indigo-600 uppercase tracking-widest mb-1">👑 TL: {item.team_leader}</p>
                          <p className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-1 rounded-md border border-purple-100 inline-block">
                              💻 AG: {item.staff_ref}
                          </p>
                      </div>
                  </div>

                  <div>
                      <h3 className="font-black text-black uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-base">🛂 {item.passport}</p>
                      <p className="text-slate-400 font-bold text-xs mt-1">📱 {item.mobile}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3.5 rounded-2xl border border-slate-100">
                       <div className="flex flex-col">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Job Category</span>
                           <span className="font-black text-black text-xs uppercase truncate pr-2">{item.job}</span>
                       </div>
                       <div className="flex flex-col pl-3 border-l border-slate-200">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-0.5">Destination</span>
                           <span className="font-black text-black text-xs uppercase">{item.country}</span>
                       </div>
                  </div>

                  <div className="flex gap-2 mt-1">
                      <button 
                          onClick={() => handleOpenEdit(item)}
                          className="bg-white border border-slate-200 text-slate-600 px-4 py-3.5 rounded-xl text-xs font-black shadow-sm active:scale-95 transition flex items-center justify-center gap-1.5"
                      >
                          <Edit3 size={16}/> Edit
                      </button>

                      {item.result === 'Sent to HQ' ? (
                          <button 
                              onClick={() => handleMarkAsFit(item)} 
                              className="flex-1 bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ✅ Mark as Fit
                          </button>
                      ) : (
                          <div className="flex-1 bg-slate-50 border border-slate-100 text-slate-400 py-3.5 rounded-xl text-center text-[10px] font-black uppercase tracking-widest flex items-center justify-center">
                              ✓ Already Processed
                          </div>
                      )}
                  </div>
              </div>
          ))}
      </div>

      {/* ==========================================
          🎯 ADMIN ADD SCHEDULE MODAL
      ========================================== */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in overflow-y-auto">
            <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 my-auto">
                <div className="bg-blue-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                    <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                    <div className="relative z-10">
                        <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                            <Calendar size={18}/> Add New Schedule
                        </h3>
                    </div>
                    <button onClick={() => setIsAddModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={18}/></button>
                </div>

                <form onSubmit={handleAddNewSchedule} className="p-7 space-y-4">
                    
                    <div className="space-y-1">
                        <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Candidate Name *</label>
                        <input required name="name" type="text" className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black text-black bg-slate-50 focus:bg-white transition-all text-sm uppercase placeholder:text-gray-300 placeholder:font-normal" placeholder="Full Name" />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Passport No *</label>
                            <input required name="passport" type="text" className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black font-mono text-black bg-slate-50 focus:bg-white transition-all text-sm uppercase placeholder:text-gray-300 placeholder:font-normal" placeholder="E0..." />
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Mobile No *</label>
                            <input required name="mobile" type="text" className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black font-mono text-black bg-slate-50 focus:bg-white transition-all text-sm placeholder:text-gray-300 placeholder:font-normal" placeholder="017..." />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Destination *</label>
                            <select 
                                required 
                                value={newCountry} 
                                onChange={handleNewCountryChange} 
                                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black text-black bg-slate-50 focus:bg-white transition-all text-sm uppercase cursor-pointer"
                            >
                                <option value="" disabled>Select Country</option>
                                {uniqueCountries.map(c => <option key={c as string} value={c as string}>{c as string}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Job Category *</label>
                            <select 
                                required 
                                value={newJob} 
                                onChange={(e) => setNewJob(e.target.value)} 
                                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black text-black bg-slate-50 focus:bg-white transition-all text-sm uppercase cursor-pointer disabled:opacity-50"
                                disabled={!newCountry}
                            >
                                <option value="" disabled>Select Job</option>
                                {workCategories.filter(c => c.country === newCountry).map(c => <option key={c.trade} value={c.trade}>{c.trade}</option>)}
                            </select>
                        </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 space-y-4">
                        <div className="space-y-1">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Team Leader *</label>
                            <select 
                                required 
                                value={selectedTeamLeader} 
                                onChange={(e) => { setSelectedTeamLeader(e.target.value); setSelectedAgent(""); }} 
                                className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black text-black bg-slate-50 focus:bg-white transition-all text-sm cursor-pointer"
                            >
                                <option value="" disabled>Select Team Leader</option>
                                {uniqueTeamLeaders.map(tl => <option key={tl as string} value={tl as string}>{tl as string}</option>)}
                            </select>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Select Agent *</label>
                                <select 
                                    required 
                                    disabled={!selectedTeamLeader}
                                    value={selectedAgent} 
                                    onChange={(e) => setSelectedAgent(e.target.value)} 
                                    className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-black text-black bg-slate-50 focus:bg-white transition-all text-sm cursor-pointer disabled:opacity-50 disabled:bg-slate-100"
                                >
                                    <option value="" disabled>Select Remote Staff</option>
                                    {allRemoteStaffs.filter(s => s.team_leader === selectedTeamLeader).map(s => <option key={s.full_name} value={s.full_name}>{s.full_name}</option>)}
                                </select>
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">HQ Arrival Date *</label>
                                <input type="date" required value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-2 border-slate-100 p-3 rounded-xl bg-slate-50 focus:bg-white transition-all font-black text-black outline-none cursor-pointer text-sm" />
                            </div>
                        </div>
                    </div>

                    <button disabled={saving} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-4 mt-2 rounded-xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-xl shadow-blue-200 active:scale-95 transition-all">
                        {saving ? <Loader2 className="animate-spin" size={18}/> : <><Save size={18}/> Save Schedule</>}
                    </button>
                </form>
            </div>
        </div>
      )}

      {/* ==========================================
          🎯 EDIT MODAL WITH DROPDOWNS
      ========================================== */}
      {isEditModalOpen && editData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
                  <div className="bg-blue-600 p-6 flex justify-between items-center text-white relative overflow-hidden">
                      <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/10 rounded-full blur-xl"></div>
                      <div className="relative z-10">
                          <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                              <Edit3 size={18}/> Edit Candidate Info
                          </h3>
                      </div>
                      <button onClick={() => setIsEditModalOpen(false)} className="relative z-10 p-2 bg-white/10 hover:bg-white/20 rounded-full transition"><X size={18}/></button>
                  </div>

                  <form onSubmit={handleUpdateCandidate} className="p-7 space-y-4">
                      
                      <div className="space-y-1">
                          <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Candidate Name</label>
                          <input required type="text" value={editData.name} onChange={(e) => setEditData({...editData, name: e.target.value})} className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-bold text-slate-800 bg-slate-50 focus:bg-white transition-all text-sm uppercase" />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-1">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Passport No</label>
                              <input required type="text" value={editData.passport} onChange={(e) => setEditData({...editData, passport: e.target.value})} className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-bold font-mono text-blue-600 bg-slate-50 focus:bg-white transition-all text-sm uppercase" />
                          </div>
                          <div className="space-y-1">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Mobile No</label>
                              <input required type="text" value={editData.mobile} onChange={(e) => setEditData({...editData, mobile: e.target.value})} className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-bold font-mono text-slate-800 bg-slate-50 focus:bg-white transition-all text-sm" />
                          </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                          <div className="space-y-1">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Destination</label>
                              <select 
                                  required 
                                  value={editData.country || ""} 
                                  onChange={(e) => setEditData({...editData, country: e.target.value, job: ""})} 
                                  className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-bold text-slate-800 bg-slate-50 focus:bg-white transition-all text-sm uppercase cursor-pointer"
                              >
                                  <option value="" disabled>Select Country</option>
                                  {uniqueCountries.map(c => <option key={c as string} value={c as string}>{c as string}</option>)}
                              </select>
                          </div>
                          <div className="space-y-1">
                              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">Job Category</label>
                              <select 
                                  required 
                                  value={editData.job || ""} 
                                  onChange={(e) => setEditData({...editData, job: e.target.value})} 
                                  className="w-full border-2 border-slate-100 p-3 rounded-xl outline-none focus:border-blue-400 font-bold text-slate-800 bg-slate-50 focus:bg-white transition-all text-sm uppercase cursor-pointer disabled:opacity-50"
                                  disabled={!editData.country}
                              >
                                  <option value="" disabled>Select Job</option>
                                  {availableTradesEdit.map(t => <option key={t as string} value={t as string}>{t as string}</option>)}
                              </select>
                          </div>
                      </div>

                      <button disabled={saving} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-4 mt-2 rounded-xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-2 shadow-xl shadow-blue-200 active:scale-95 transition-all">
                          {saving ? <Loader2 className="animate-spin" size={18}/> : <><Save size={18}/> Save Changes</>}
                      </button>
                  </form>
              </div>
          </div>
      )}

    </div>
  );
}