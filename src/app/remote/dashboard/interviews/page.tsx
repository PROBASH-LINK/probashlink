// ফাইল পাথ: src/app/management/dashboard/remote-staff/passports/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2, Calendar, Clock, Edit3, X, CalendarClock, Building2, Stethoscope } from "lucide-react";

// Helper function to get default date (+2 days)
const getTwoDaysLater = () => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

export default function RemotePassportsPage() {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const[currentUser, setCurrentUser] = useState<any>(null);

  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedCountry, setSelectedCountry] = useState("Saudi Arabia");
  const [selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const [appointmentDate, setAppointmentDate] = useState(getTwoDaysLater());

  // 🎯 Scheduling States
  const[isModalOpen, setIsModalOpen] = useState(false);
  const[isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const[newDate, setNewDate] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    
    try {
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        setCurrentUser(sessionUser);
        const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";

        // ১. রিমোট স্টাফদের লিস্ট বের করা (Team Leader Filter সহ)
        let staffQuery = supabase.from('remote_staff_list').select('full_name, team_leader').eq('status', 'Approved');
        
        if (!isAdminOrHR) {
            staffQuery = staffQuery.eq('team_leader', sessionUser.username);
        }

        const { data: remoteStaffs } = await staffQuery;
        const staffNames = remoteStaffs ? remoteStaffs.map(s => s.full_name) :[];

        // ২. ডাটা আনা
        if (staffNames.length > 0) {
            const { data, error } = await supabase
              .from('interview_list')
              .select('*')
              .in('staff_ref', staffNames) 
              .in('result',['Pending', 'Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared']) 
              .order('appointment_date', { ascending: true }); 

            if (!error && data) {
                setCandidates(data);
            }
        } else {
            setCandidates([]);
        }

        // Fetch Work Categories for Modal
        const { data: cData } = await supabase.from('work_categories').select('*');
        if (cData) {
            setWorkCategories(cData);
            const jobs = cData.filter((item: any) => item.country === selectedCountry);
            setAvailableJobs(jobs);
        }

    } catch (error) {
        console.error("Fetch Error:", error);
    } finally {
        setLoading(false);
    }
  },[selectedCountry]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCountryChange = (e: any) => {
    const country = e.target.value; 
    setSelectedCountry(country);
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs); 
    const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
    setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : "")); 
  };

  // ==========================================
  // 🎯 Add New Schedule (No PDF, No Message)
  // ==========================================
  const handleAddNewSchedule = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;

    const newData = {
      name: (form.elements.namedItem('name') as HTMLInputElement).value, 
      mobile: (form.elements.namedItem('mobile') as HTMLInputElement).value, 
      passport: (form.elements.namedItem('passport') as HTMLInputElement).value,
      country: (form.elements.namedItem('country') as HTMLSelectElement).value, 
      job: (form.elements.namedItem('job') as HTMLSelectElement).value, 
      staff_ref: currentUser?.name || "Remote Staff",
      appointment_date: appointmentDate, 
      appointment_time: "10:00 AM", 
      result: "Pending" 
    };
    
    const { error } = await supabase.from('interview_list').insert([newData]);
    
    if (!error) { 
        toast.success("Schedule Added Successfully!");
        setIsModalOpen(false); 
        fetchData(); 
    } else { 
        toast.error("Error: " + error.message); 
    }
  };

  // ==========================================
  // 🎯 Change Existing Schedule Date
  // ==========================================
  const handleUpdateSchedule = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newDate || !selectedCandidate) return;

      try {
          const { error } = await supabase
              .from('interview_list')
              .update({ appointment_date: newDate })
              .eq('id', selectedCandidate.id);

          if (error) throw error;

          toast.success("অফিসে আসার তারিখ সফলভাবে আপডেট হয়েছে!");
          setIsScheduleModalOpen(false);
          fetchData();
      } catch (err: any) {
          toast.error("Error: " + err.message);
      }
  };

  // ==========================================
  // 🎯 Send to HQ (With WhatsApp to Team Leader)
  // ==========================================
  const handleSendToHQ = async (customer: any) => {
    if (confirm(`Send ${customer.name} to Head Office? \n\nThis will notify your Team Leader.`)) {
      
      const { error } = await supabase.from('interview_list').update({ result: 'Sent to HQ' }).eq('id', customer.id);
      
      if(!error) {
          toast.success("✅ Sent to HQ successfully!");
          fetchData(); 

          // 🚀 টিম লিডারের নাম্বার বের করে মেসেজ পাঠানো
          try {
              const { data: remoteStaffData } = await supabase.from('remote_staff_list').select('team_leader').eq('full_name', customer.staff_ref).maybeSingle();
              
              if (remoteStaffData && remoteStaffData.team_leader) {
                  const { data: teamLeaderData } = await supabase.from('staff_list').select('phone, name').eq('username', remoteStaffData.team_leader).maybeSingle();
                  
                  if (teamLeaderData && teamLeaderData.phone) {
                      let tlPhone = teamLeaderData.phone.replace(/\D/g, '');
                      if (tlPhone.length === 11 && tlPhone.startsWith("01")) tlPhone = "88" + tlPhone;

                      const msg = `🔔 *Attention: ${teamLeaderData.name}*\n\nআপনার রিমোট স্টাফ (*${customer.staff_ref}*) নিচের ক্লায়েন্টকে অফিসে পাঠিয়েছে।\n\n*ক্লাইন্ট ডিটেইলস:*\n👤 ক্লাইন্ট নাম: ${customer.name}\n🛂 ক্লাইন্ট পাসপোর্ট নাম্বার: ${customer.passport || 'N/A'}\n📱 ক্লাইন্ট ফোন নাম্বার: ${customer.mobile}\n\nদয়া করে অফিসে রিসিভ করার ব্যবস্থা করুন।\n- Al Islah Management`;

                      await fetch('/api/send-whatsapp', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ phone: tlPhone, message: msg, target: 'staff' })
                      });
                  }
              }
          } catch (err) {
              console.error("WA Notification Failed", err);
          }
      } else {
          toast.error("Error: " + error.message);
      }
    }
  };

  // ==========================================
  // 🎯 Mark as Medical Fit (Admin/Team Leader)
  // ==========================================
  const handleMarkAsFit = async (candidate: any) => {
    if (!confirm(`Mark ${candidate.name} as Medical Fit?\n\nThis will unlock ৳3000 commission for ${candidate.staff_ref}.`)) return;

    try {
        const { error: updateError } = await supabase.from('interview_list').update({ result: 'PASSED' }).eq('id', candidate.id);
        if (updateError) throw new Error("Failed to update interview status.");

        let assignedTeamLeader = "Admin"; 
        const { data: staffData } = await supabase.from('remote_staff_list').select('team_leader').eq('full_name', candidate.staff_ref).maybeSingle();

        if (staffData && staffData.team_leader) {
            assignedTeamLeader = staffData.team_leader;
        }

        let jobRate = 0;
        if (candidate.country && candidate.job) {
            const { data: categoryData } = await supabase.from('work_categories').select('rate').eq('country', candidate.country).eq('trade', candidate.job).maybeSingle();
            if (categoryData && categoryData.rate) jobRate = parseFloat(categoryData.rate) || 0;
        }

        const dbPassportData = {
            unique_id: Math.floor(1000 + Math.random() * 9000).toString(),
            name: candidate.name,
            passport_no: candidate.passport || `NOPASS-${Math.floor(Math.random() * 9999)}`,
            mobile: candidate.mobile,
            category: candidate.job,
            staff: assignedTeamLeader, 
            date: new Date().toISOString().split('T')[0],
            amount: jobRate, 
            paid: 0, 
            due: jobRate,   
            status: "Active",
            medical_status: "FIT"
        };
        
        const { data: existing } = await supabase.from('passport_list').select('passport_no').eq('passport_no', candidate.passport).maybeSingle();

        if (!existing || !candidate.passport) {
            const { error: insertError } = await supabase.from('passport_list').insert([dbPassportData]);
            if (insertError) throw new Error("Failed to insert into Passport List: " + insertError.message);
        }
        
        toast.success("✅ Marked as Medical Fit! Commission Unlocked.");
        fetchData();
    } catch (err: any) {
        toast.error("Error: " + err.message);
    }
  };

  // 🎯 তারিখ অনুযায়ী ব্যাজ (Badge) দেখানোর লজিক
  const getDateBadge = (dateStr: string) => {
      if (!dateStr) return <span className="text-gray-400 font-bold text-[10px]">No Date Set</span>;
      
      const today = new Date().toISOString().split('T')[0];
      if (dateStr === today) {
          return <span className="bg-green-100 text-green-700 border border-green-200 px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest animate-pulse">🎯 Arriving Today</span>;
      } else if (dateStr < today) {
          return <span className="bg-red-50 text-red-600 border border-red-100 px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest">⚠️ Overdue</span>;
      } else {
          return <span className="bg-blue-50 text-blue-600 border border-blue-100 px-2 py-1 rounded text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-max"><Clock size={10}/> Upcoming</span>;
      }
  };

  // 🎯 Simplified Stats & Unique Countries Fix
  const scheduledCount = candidates.filter(c => c.result === "Pending").length;
  const arrivedCount = candidates.filter(c => c.result === "Sent to HQ").length;
  const fitCount = candidates.filter(c => c.result === "PASSED" || c.result === "Withdraw Requested" || c.result === "Commission Cleared").length;
  
  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">WORKSPACE</p>
            <h1 className="text-2xl md:text-3xl font-black text-black">
                My Schedule
            </h1>
        </div>
        
        <div className="flex gap-3 w-full md:w-auto">
            <button 
                onClick={fetchData} 
                className="flex-1 md:flex-none bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2"
            >
                🔄 Refresh
            </button>
            <button 
                onClick={() => { 
                    setIsModalOpen(true); 
                    setAppointmentDate(getTwoDaysLater());
                }} 
                className="flex-1 md:flex-none bg-blue-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition active:scale-95 flex items-center justify-center gap-2 text-xs uppercase tracking-widest"
            >
                <span>📅</span> Add Schedule
            </button>
        </div>
      </div>

      {/* ==========================================
          STATS UI
      ========================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Scheduled to Arrive</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{scheduledCount}</h2>
          </div>
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-orange-100"><CalendarClock size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sent to HQ</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{arrivedCount}</h2>
          </div>
          <div className="w-14 h-14 bg-purple-50 text-purple-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-purple-100"><Building2 size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Medical Fit (Commission)</p>
            <h2 className="text-3xl font-black text-slate-800 mt-1">{fitCount}</h2>
          </div>
          <div className="w-14 h-14 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-green-100"><Stethoscope size={28}/></div>
        </div>
      </div>

      {/* ==========================================
          DESKTOP VIEW TABLE
      ========================================== */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_10px_40px_rgba(0,0,0,0.03)] border border-slate-100 overflow-hidden w-full">
          <div className="p-6 border-b border-slate-50 bg-slate-50/50 flex justify-between items-center">
              <h2 className="text-sm font-black text-black uppercase tracking-widest">Scheduled Customers</h2>
              <p className="text-xs font-bold text-gray-500">Total: {candidates.length} Files</p>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Candidate Info</th>
                          <th className="px-6 py-5">Job & Destination</th>
                          <th className="px-6 py-5">Agent Ref</th>
                          <th className="px-6 py-5">HQ Arrival Date</th>
                          <th className="px-6 py-5 text-center">Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                      {loading ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" /> Loading...</td></tr>
                      ) : candidates.length === 0 ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No scheduled customers yet.</td></tr>
                      ) : candidates.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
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
                                      <span className="font-black text-slate-700">{item.job}</span>
                                      <span className="text-[10px] font-black uppercase tracking-widest bg-slate-100 text-slate-500 px-2.5 py-1 rounded-md border border-slate-200">
                                          {item.country}
                                      </span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-purple-50 text-purple-700 border border-purple-100 shadow-sm">
                                      💻 {item.staff_ref}
                                  </span>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1">
                                      <div className="flex items-center gap-2">
                                          <span className="font-bold text-sm text-gray-800">{item.appointment_date || "Not Set"}</span>
                                          {(item.result === 'Pending' || item.result === 'Sent to HQ') && (
                                              <button onClick={() => { setSelectedCandidate(item); setNewDate(item.appointment_date || ""); setIsScheduleModalOpen(true); }} className="text-blue-500 hover:text-blue-700 transition" title="Change Date">
                                                  <Edit3 size={14}/>
                                              </button>
                                          )}
                                      </div>
                                      {(item.result === 'Pending' || item.result === 'Sent to HQ') ? getDateBadge(item.appointment_date) : (
                                          <span className="text-[10px] font-bold text-green-600 uppercase tracking-widest">Medical Done</span>
                                      )}
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  {item.result === 'Pending' ? (
                                      <button 
                                          onClick={() => handleSendToHQ(item)} 
                                          className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-black transition shadow-md active:scale-95 flex items-center justify-center gap-1.5 mx-auto tracking-widest uppercase"
                                      >
                                          ✈️ Send to HQ
                                      </button>
                                  ) : item.result === 'Sent to HQ' ? (
                                      (currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                        <button 
                                            onClick={() => handleMarkAsFit(item)} 
                                            className="bg-[#25D366] hover:bg-[#1DA851] text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center justify-center gap-1.5 mx-auto"
                                        >
                                            <span>✅</span> Mark as Fit
                                        </button>
                                      ) : (
                                        <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-orange-50 text-orange-600 border border-orange-100">
                                            ⏳ Processing HQ
                                        </span>
                                      )
                                  ) : (
                                      <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-600 border border-blue-100">
                                          💸 Commissioned
                                      </span>
                                  )}
                              </td>
                          </tr>
                      ))}
                  </tbody>
              </table>
          </div>
      </div>

      {/* ==========================================
          MOBILE CARD VIEW (Fixed List Visibility)
      ========================================== */}
      <div className="md:hidden flex flex-col gap-4 mt-6">
          
          <div className="px-2 flex justify-between items-center mb-2">
              <h2 className="text-sm font-black text-black uppercase tracking-widest">Customer List</h2>
              <p className="text-xs font-bold text-gray-500">Total: {candidates.length} Files</p>
          </div>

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
                  
                  {/* Top: Arrival Date & Ref Badge */}
                  <div className="flex justify-between items-start border-b border-dashed border-gray-200 pb-3">
                      <div className="flex flex-col items-start gap-1">
                          <span className="text-[9px] font-black text-gray-400 uppercase tracking-widest">HQ Arrival Date</span>
                          <div className="flex items-center gap-2">
                              <span className="font-black text-black flex items-center gap-1"><Calendar size={12} className="text-blue-500"/> {item.appointment_date || "Not Set"}</span>
                              {(item.result === 'Pending' || item.result === 'Sent to HQ') && (
                                  <button onClick={() => { setSelectedCandidate(item); setNewDate(item.appointment_date || ""); setIsScheduleModalOpen(true); }} className="text-blue-500 bg-blue-50 p-1 rounded-md">
                                      <Edit3 size={12}/>
                                  </button>
                              )}
                          </div>
                          {(item.result === 'Pending' || item.result === 'Sent to HQ') && getDateBadge(item.appointment_date)}
                      </div>
                      
                      <div className="flex flex-col items-end gap-1.5">
                          <div className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-1 rounded-md border border-purple-100 text-right">
                              💻 {item.staff_ref}
                          </div>
                          {item.result === 'Sent to HQ' && <span className="px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-orange-50 text-orange-600 border-orange-100">⏳ Processing</span>}
                          {item.result === 'PASSED' && <span className="px-2 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-green-50 text-green-600 border-green-100">🏥 Medical Fit</span>}
                      </div>
                  </div>

                  {/* Middle: Candidate Info */}
                  <div>
                      <h3 className="font-black text-black uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-base">🛂 {item.passport}</p>
                      <p className="text-gray-500 font-bold text-xs mt-0.5">📱 {item.mobile}</p>
                  </div>

                  {/* Info Grid: Job & Country */}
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

                  {/* Action Buttons */}
                  <div className="mt-1">
                      {item.result === 'Pending' ? (
                          <button 
                              onClick={() => handleSendToHQ(item)} 
                              className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ✈️ Send to HQ
                          </button>
                      ) : item.result === 'Sent to HQ' ? (
                          (currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                              <button 
                                  onClick={() => handleMarkAsFit(item)} 
                                  className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                              >
                                  ✅ Mark as Medical Fit
                              </button>
                          ) : (
                              <div className="w-full bg-orange-50 text-orange-600 py-3.5 rounded-xl text-center text-xs font-black border border-orange-100 tracking-widest uppercase">
                                  ⏳ Waiting for HQ Approval
                              </div>
                          )
                      ) : (
                          <div className="w-full bg-blue-50 text-blue-600 py-3.5 rounded-xl text-center text-xs font-black border border-blue-100 tracking-widest uppercase">
                              💸 Commission Processed
                          </div>
                      )}
                  </div>
              </div>
          ))}
      </div>

      {/* 🎯 Add Schedule Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in duration-300">
                <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                    <span className="font-black uppercase tracking-widest text-xs">Add New Schedule</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-white hover:text-red-200 transition text-2xl">✕</button>
                </div>
                <form onSubmit={handleAddNewSchedule} className="p-6 md:p-8 space-y-5 bg-white">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Customer Name *</label>
                        <input required name="name" className="w-full border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="Full Name" />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Mobile No *</label>
                            <input required name="mobile" className="w-full border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-bold text-slate-700 text-sm" placeholder="017..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Passport No *</label>
                            <input required name="passport" className="w-full border-2 border-slate-100 p-3.5 rounded-2xl outline-none focus:border-blue-500 bg-slate-50 focus:bg-white transition font-mono font-bold text-slate-700 text-sm" placeholder="E0..." />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Destination *</label>
                            <select required name="country" value={selectedCountry} onChange={handleCountryChange} className="w-full border-2 border-slate-100 p-3.5 rounded-2xl bg-slate-50 focus:bg-white font-bold text-slate-700 outline-none appearance-none cursor-pointer transition text-sm">
                                {uniqueCountries.map((c:any, i:number) => <option key={i} value={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Job Trade *</label>
                            <select required name="job" value={selectedJob} onChange={(e) => setSelectedJob(e.target.value)} className="w-full border-2 border-slate-100 p-3.5 rounded-2xl bg-slate-50 focus:bg-white font-bold text-slate-700 outline-none appearance-none cursor-pointer transition text-sm">
                                {availableJobs.map((j:any, i:number) => <option key={i} value={j.trade}>{j.trade}</option>)}
                            </select>
                        </div>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Expected Arrival Date *</label>
                        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-2 border-slate-100 p-3.5 rounded-2xl bg-slate-50 focus:bg-white transition font-black text-slate-800 outline-none cursor-pointer text-sm" />
                    </div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-4 mt-2 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition uppercase tracking-widest text-xs active:scale-95">Save Schedule</button>
                </form>
            </div>
        </div>
      )}

      {/* 🎯 Change Schedule Modal */}
      {isScheduleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95">
                  <div className="bg-slate-900 p-5 flex justify-between items-center text-white">
                      <h3 className="font-black text-sm uppercase tracking-widest">📅 Change Date</h3>
                      <button onClick={() => setIsScheduleModalOpen(false)} className="hover:text-red-500 transition"><X size={20}/></button>
                  </div>
                  <form onSubmit={handleUpdateSchedule} className="p-6">
                      <p className="text-xs text-gray-500 font-bold mb-4">কাস্টমার <span className="text-black font-black uppercase">{selectedCandidate?.name}</span> কবে অফিসে আসবে সেই তারিখ নির্ধারণ করুন:</p>
                      
                      <div className="mb-6">
                          <input 
                              type="date" 
                              required
                              value={newDate} 
                              onChange={(e) => setNewDate(e.target.value)} 
                              className="w-full border-2 border-gray-200 p-3 rounded-xl font-bold text-gray-800 outline-none focus:border-blue-500 transition"
                          />
                      </div>

                      <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-95 transition">
                          Update Schedule
                      </button>
                  </form>
              </div>
          </div>
      )}

    </div>
  );
}