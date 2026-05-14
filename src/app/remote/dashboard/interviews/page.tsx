// ফাইল পাথ: src/app/management/dashboard/remote-staff/passports/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2, Calendar, Clock, Edit3, X, CalendarClock, Building2, Stethoscope, MapPin, Briefcase, User, Phone, FileText } from "lucide-react";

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
  const [currentUser, setCurrentUser] = useState<any>(null);

  const [workCategories, setWorkCategories] = useState<any[]>([]);
  const [availableJobs, setAvailableJobs] = useState<any[]>([]);
  const [selectedCountry, setSelectedCountry] = useState("Saudi Arabia");
  const [selectedJob, setSelectedJob] = useState("Food Delivery Car"); 
  const [appointmentDate, setAppointmentDate] = useState(getTwoDaysLater());

  // 🎯 Scheduling States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [newDate, setNewDate] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    
    try {
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        setCurrentUser(sessionUser);
        
        const staffName = sessionUser.name || sessionUser.full_name || "Remote Staff";
        const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";

        let staffQuery = supabase.from('remote_staff_list').select('full_name, team_leader').eq('status', 'Approved');
        
        if (!isAdminOrHR) {
            staffQuery = staffQuery.eq('team_leader', staffName);
        }

        const { data: remoteStaffs } = await staffQuery;
        
        // 🚀 Staff to Team Leader Mapping
        const staffMap: Record<string, string> = {};
        const staffNames: string[] =[];
        if (remoteStaffs) {
            remoteStaffs.forEach(s => {
                staffNames.push(s.full_name);
                staffMap[s.full_name] = s.team_leader;
            });
        }

        let query = supabase
            .from('interview_list')
            .select('*')
            .in('result',['Pending', 'Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared']) 
            .order('appointment_date', { ascending: true }); 

        if (!isAdminOrHR) {
            query = query.eq('staff_ref', staffName);
        }

        const { data, error } = await query;

        if (!error && data) {
            // 🎯 ডাটার সাথে Team Leader যুক্ত করা হচ্ছে
            const enrichedData = data.map(item => ({
                ...item,
                team_leader: staffMap[item.staff_ref] || "Admin/HQ"
            }));
            setCandidates(enrichedData);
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
  }, [selectedCountry]);

  useEffect(() => {
    fetchData();
  },[fetchData]);

  const handleCountryChange = (e: any) => {
    const country = e.target.value; 
    setSelectedCountry(country);
    const jobs = workCategories.filter(item => item.country === country);
    setAvailableJobs(jobs); 
    const hasFoodDelivery = jobs.some(j => j.trade === "Food Delivery Car");
    setSelectedJob(hasFoodDelivery ? "Food Delivery Car" : (jobs.length > 0 ? jobs[0].trade : "")); 
  };

  // ==========================================
  // 🎯 Add New Schedule & Send WhatsApp
  // ==========================================
  const handleAddNewSchedule = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const staffName = currentUser?.name || currentUser?.full_name || "Remote Staff";

    const newData = {
      name: (form.elements.namedItem('name') as HTMLInputElement).value, 
      mobile: (form.elements.namedItem('mobile') as HTMLInputElement).value, 
      passport: (form.elements.namedItem('passport') as HTMLInputElement).value, 
      country: (form.elements.namedItem('country') as HTMLSelectElement).value, 
      job: (form.elements.namedItem('job') as HTMLSelectElement).value, 
      staff_ref: staffName, 
      appointment_date: appointmentDate, 
      appointment_time: "10:00 AM", 
      result: "Pending" 
    };
    
    const { data, error } = await supabase.from('interview_list').insert([newData]).select();
    
    if (!error && data) { 
        toast.success("Schedule Added Successfully!");
        
        // Optimistic Update
        const insertedData = { ...data[0], team_leader: "Loading..." }; 
        setCandidates(prev => [...prev, insertedData].sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime()));
        
        setIsModalOpen(false); 
        fetchData(); 

        // 📲 🚀 WhatsApp to Team Leader
        try {
            // 🚀 রিমোট স্টাফের whatsapp_number ফেচ করা হচ্ছে
            const { data: remoteStaffData } = await supabase.from('remote_staff_list').select('team_leader, whatsapp_number').ilike('full_name', staffName).maybeSingle();
            
            if (remoteStaffData && remoteStaffData.team_leader) {
                let tlPhone = null;
                let remoteStaffPhone = remoteStaffData.whatsapp_number || "Not Found";

                // ১. Username অনুযায়ী খুঁজুন
                const { data: byUsername } = await supabase.from('staff_list').select('phone').ilike('username', remoteStaffData.team_leader).maybeSingle();
                if (byUsername && byUsername.phone) tlPhone = byUsername.phone;

                // ২. Name অনুযায়ী খুঁজুন (যদি Username দিয়ে না পাওয়া যায়)
                if (!tlPhone) {
                    const { data: byName } = await supabase.from('staff_list').select('phone').ilike('name', remoteStaffData.team_leader).maybeSingle();
                    if (byName && byName.phone) tlPhone = byName.phone;
                }

                if (tlPhone) {
                    let sPhone = tlPhone.replace(/\D/g, '');
                    if (sPhone.length === 11 && sPhone.startsWith("01")) sPhone = "88" + sPhone;
                    const formattedPhone = sPhone.startsWith('+') ? sPhone : `+${sPhone}`;

                    // 🚀 মেসেজ আপডেট: রিমোট স্টাফের নাম এবং নাম্বার একসাথে
                    const msg = `📅 *নতুন শিডিউল এন্ট্রি!*\n\nআপনার টিমের রিমোট স্টাফ (*${staffName}*, 📞 ${remoteStaffPhone}) নতুন একজন ক্যান্ডিডেটের শিডিউল তৈরি করেছেন।\n\n👤 *ক্যান্ডিডেট ইনফো:*\nনাম: ${newData.name}\nপাসপোর্ট: ${newData.passport}\nমোবাইল: ${newData.mobile}\n\n💼 *কাজের বিবরণ:*\nট্রেড: ${newData.job}\nদেশ: ${newData.country}\n\n🗓️ *অফিসে আসার তারিখ:* ${newData.appointment_date}\n\nদয়া করে ফলোআপ করুন।\n- *AL ISLAH INT. RL-1628*`;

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
                    
                    if(waData.sent) {
                        toast.success("✅ Team Leader Notified via WhatsApp!");
                    } else {
                        console.error("WA Not sent:", waData);
                        toast.error("⚠️ Failed to send WhatsApp message (API Error).");
                    }
                } else {
                    console.warn("TL Phone not found.");
                    toast.error("⚠️ WhatsApp Error: Team Leader's Phone Number Not Found!");
                }
            } else {
                toast.error("⚠️ Team Leader not mapped to this staff.");
            }
        } catch (err) { console.error("WA Notification Failed", err); }

    } else { 
        toast.error("Error: " + error?.message); 
    }
  };

  // ==========================================
  // 🎯 Change Existing Schedule Date
  // ==========================================
  const handleUpdateSchedule = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newDate || !selectedCandidate) return;

      try {
          setCandidates(prev => prev.map(c => c.id === selectedCandidate.id ? { ...c, appointment_date: newDate } : c).sort((a, b) => new Date(a.appointment_date).getTime() - new Date(b.appointment_date).getTime()));
          setIsScheduleModalOpen(false);

          const { error } = await supabase.from('interview_list').update({ appointment_date: newDate }).eq('id', selectedCandidate.id);
          if (error) throw error;

          toast.success("অফিসে আসার তারিখ সফলভাবে আপডেট হয়েছে!");
          fetchData();
      } catch (err: any) { toast.error("Error: " + err.message); }
  };

  // ==========================================
  // 🎯 Send to HQ (With Advanced WhatsApp via Ultramsg)
  // ==========================================
  const handleSendToHQ = async (customer: any) => {
    if (confirm(`Send ${customer.name} to Head Office? \n\nThis will notify your Team Leader.`)) {
      
      setCandidates(prev => prev.map(c => c.id === customer.id ? { ...c, result: 'Sent to HQ' } : c));

      const { error } = await supabase.from('interview_list').update({ result: 'Sent to HQ' }).eq('id', customer.id);
      
      if(!error) {
          toast.success("✅ Sent to HQ successfully!");

          try {
              // 🚀 রিমোট স্টাফের whatsapp_number ফেচ করা হচ্ছে
              const { data: remoteStaffData } = await supabase.from('remote_staff_list').select('team_leader, whatsapp_number').ilike('full_name', customer.staff_ref).maybeSingle();
              
              if (remoteStaffData && remoteStaffData.team_leader) {
                  let tlPhone = null;
                  let remoteStaffPhone = remoteStaffData.whatsapp_number || "Not Found";

                  // ১. Username অনুযায়ী খুঁজুন
                  const { data: byUsername } = await supabase.from('staff_list').select('phone').ilike('username', remoteStaffData.team_leader).maybeSingle();
                  if (byUsername && byUsername.phone) tlPhone = byUsername.phone;

                  // ২. Name অনুযায়ী খুঁজুন
                  if (!tlPhone) {
                      const { data: byName } = await supabase.from('staff_list').select('phone').ilike('name', remoteStaffData.team_leader).maybeSingle();
                      if (byName && byName.phone) tlPhone = byName.phone;
                  }
                  
                  if (tlPhone) {
                      let sPhone = tlPhone.replace(/\D/g, '');
                      if (sPhone.length === 11 && sPhone.startsWith("01")) sPhone = "88" + sPhone;
                      const formattedPhone = sPhone.startsWith('+') ? sPhone : `+${sPhone}`;

                      // 🚀 মেসেজ আপডেট: রিমোট স্টাফের নাম এবং নাম্বার একসাথে
                      const msg = `🚀 *ক্যান্ডিডেট অফিসে পাঠানো হয়েছে!*\n\nআপনার টিমের রিমোট স্টাফ (*${customer.staff_ref}*, 📞 ${remoteStaffPhone}) নিচের ক্যান্ডিডেটকে হেড অফিসে পাঠিয়েছেন।\n\n👤 *ক্যান্ডিডেট ইনফো:*\nনাম: ${customer.name}\nপাসপোর্ট: ${customer.passport || 'N/A'}\nমোবাইল: ${customer.mobile}\n\n💼 *কাজের বিবরণ:*\nট্রেড: ${customer.job}\nদেশ: ${customer.country}\n\n🗓️ *অফিসে আসার কথা ছিল:* ${customer.appointment_date || 'N/A'}\n\nদয়া করে ক্যান্ডিডেটকে অফিসে রিসিভ করার ব্যবস্থা করুন।\n- *AL ISLAH INT. RL-1628*`;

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
                          toast.success("✅ WA Notification Sent to TL!");
                      } else {
                          console.error("WA Not sent:", waData);
                          toast.error("⚠️ Failed to send WhatsApp message (API Error).");
                      }
                  } else {
                      console.warn("TL Phone not found in DB.");
                      toast.error("⚠️ WhatsApp Error: Team Leader's Phone Number Not Found!");
                  }
              } else {
                  console.warn("Team Leader not mapped for this staff.");
              }
          } catch (err) { console.error("WA Notification Failed", err); }
      } else {
          toast.error("Error: " + error.message);
      }
    }
  };

  const handleMarkAsFit = async (candidate: any) => {
    if (!confirm(`Mark ${candidate.name} as Medical Fit?\n\nThis will unlock ৳3000 commission for ${candidate.staff_ref}.`)) return;

    try {
        const { error: updateError } = await supabase.from('interview_list').update({ result: 'PASSED' }).eq('id', candidate.id);
        if (updateError) throw new Error("Failed to update interview status.");

        let assignedTeamLeader = candidate.team_leader || "Admin"; 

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
            amount: jobRate, paid: 0, due: jobRate,   
            status: "Active", medical_status: "FIT"
        };
        
        const { data: existing } = await supabase.from('passport_list').select('passport_no').eq('passport_no', candidate.passport).maybeSingle();

        if (!existing || !candidate.passport) {
            await supabase.from('passport_list').insert([dbPassportData]);
        }
        
        toast.success("✅ Marked as Medical Fit! Commission Unlocked.");
        fetchData();
    } catch (err: any) { toast.error("Error: " + err.message); }
  };

  const getDateBadge = (dateStr: string) => {
      if (!dateStr) return <span className="text-gray-400 font-bold text-[10px]">No Date Set</span>;
      const today = new Date().toISOString().split('T')[0];
      if (dateStr === today) {
          return <span className="bg-green-50 text-green-700 border border-green-100 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-widest animate-pulse shadow-sm">🎯 Arriving Today</span>;
      } else if (dateStr < today) {
          return <span className="bg-red-50 text-red-600 border border-red-100 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-widest shadow-sm">⚠️ Overdue</span>;
      } else {
          return <span className="bg-blue-50 text-blue-600 border border-blue-100 px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-widest flex items-center gap-1 w-max shadow-sm"><Clock size={10}/> Upcoming</span>;
      }
  };

  const uniqueCountries = Array.from(new Set(workCategories.map((item: any) => item.country)));

  const scheduledCount = candidates.filter(c => c.result === "Pending").length;
  const arrivedCount = candidates.filter(c => c.result === "Sent to HQ").length;
  const fitCount = candidates.filter(c => c.result === "PASSED" || c.result === "Withdraw Requested" || c.result === "Commission Cleared").length;

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">WORKSPACE</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-900">My Schedule</h1>
        </div>
        
        <div className="flex gap-3 w-full md:w-auto">
            <button onClick={fetchData} className="flex-1 md:flex-none bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2">
                🔄 Refresh
            </button>
            <button onClick={() => { setIsModalOpen(true); setAppointmentDate(getTwoDaysLater()); }} className="flex-1 md:flex-none bg-blue-600 text-white px-6 py-3.5 rounded-2xl font-black shadow-lg shadow-blue-200 hover:bg-blue-700 transition active:scale-95 flex items-center justify-center gap-2 text-xs uppercase tracking-widest">
                <Calendar size={16}/> Add Schedule
            </button>
        </div>
      </div>

      {/* Stats UI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between group hover:border-orange-200 transition-colors">
          <div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Scheduled to Arrive</p><h2 className="text-3xl font-black text-slate-800 mt-1">{scheduledCount}</h2></div>
          <div className="w-14 h-14 bg-orange-50 text-orange-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-orange-100 group-hover:scale-110 transition-transform"><CalendarClock size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between group hover:border-purple-200 transition-colors">
          <div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Sent to HQ</p><h2 className="text-3xl font-black text-slate-800 mt-1">{arrivedCount}</h2></div>
          <div className="w-14 h-14 bg-purple-50 text-purple-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-purple-100 group-hover:scale-110 transition-transform"><Building2 size={28}/></div>
        </div>
        <div className="bg-white p-6 rounded-[1.5rem] shadow-sm border border-slate-100 flex items-center justify-between group hover:border-green-200 transition-colors">
          <div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Medical Fit</p><h2 className="text-3xl font-black text-slate-800 mt-1">{fitCount}</h2></div>
          <div className="w-14 h-14 bg-green-50 text-green-500 rounded-2xl flex items-center justify-center text-3xl shadow-sm border border-green-100 group-hover:scale-110 transition-transform"><Stethoscope size={28}/></div>
        </div>
      </div>

      {/* Desktop Table View */}
      <div className="hidden md:block bg-white rounded-[2rem] shadow-[0_4px_20px_-4px_rgba(0,0,0,0.02)] border border-slate-100 overflow-hidden w-full">
          <div className="p-6 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
              <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                  <User size={16} className="text-blue-500"/> Scheduled Customers
              </h2>
              <p className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full border border-slate-200 shadow-sm">Total: {candidates.length} Files</p>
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
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-500 mb-2" /> Loading Details...</td></tr>
                      ) : candidates.length === 0 ? (
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No scheduled customers yet.</td></tr>
                      ) : candidates.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50/80 transition duration-150">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              
                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-slate-800 uppercase text-sm">{item.name}</span>
                                      <span className="text-[11px] font-mono font-black text-blue-600 mt-1 bg-blue-50 px-2 py-0.5 rounded-md w-fit">🛂 PP: {item.passport || "N/A"}</span>
                                      <span className="text-[10px] font-bold text-slate-500 mt-1 flex items-center gap-1"><Phone size={10}/> {item.mobile}</span>
                                  </div>
                              </td>

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1.5">
                                      <span className="font-black text-slate-700">{item.job}</span>
                                      <span className="text-[10px] font-black uppercase tracking-widest bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md border border-slate-200 flex items-center gap-1">
                                          <MapPin size={10}/> {item.country}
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

                              <td className="px-6 py-5">
                                  <div className="flex flex-col items-start gap-1.5">
                                      <div className="flex items-center gap-2">
                                          <span className="font-bold text-sm text-slate-800">{item.appointment_date || "Not Set"}</span>
                                          {(item.result === 'Pending' || item.result === 'Sent to HQ') && (
                                              <button onClick={() => { setSelectedCandidate(item); setNewDate(item.appointment_date || ""); setIsScheduleModalOpen(true); }} className="text-blue-500 hover:text-blue-700 bg-blue-50 p-1 rounded-md transition" title="Change Date">
                                                  <Edit3 size={14}/>
                                              </button>
                                          )}
                                      </div>
                                      {(item.result === 'Pending' || item.result === 'Sent to HQ') ? getDateBadge(item.appointment_date) : (
                                          <span className="text-[10px] font-black text-green-600 bg-green-50 px-2.5 py-1 rounded-md border border-green-100 uppercase tracking-widest">🏥 Medical Done</span>
                                      )}
                                  </div>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  {item.result === 'Pending' ? (
                                      <button onClick={() => handleSendToHQ(item)} className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl text-xs font-black transition shadow-md active:scale-95 flex items-center justify-center gap-1.5 mx-auto tracking-widest uppercase">
                                          ✈️ Send to HQ
                                      </button>
                                  ) : item.result === 'Sent to HQ' ? (
                                      (currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                        <button onClick={() => handleMarkAsFit(item)} className="bg-[#10b981] hover:bg-[#059669] text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center justify-center gap-1.5 mx-auto">
                                            <Stethoscope size={14}/> Mark as Fit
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

      {/* Mobile Card View */}
      <div className="md:hidden flex flex-col gap-4 mt-6">
          <div className="px-1 flex justify-between items-center mb-2">
              <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                  <User size={16} className="text-blue-500"/> List
              </h2>
              <p className="text-xs font-bold text-slate-500 bg-white px-3 py-1 rounded-full border border-slate-200 shadow-sm">{candidates.length} Files</p>
          </div>

          {loading ? (
              <div className="text-center py-20 text-slate-400 font-black tracking-widest uppercase flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                  Loading...
              </div>
          ) : candidates.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-60 bg-white rounded-[2rem] border border-slate-200 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Schedules Yet</p>
              </div>
          ) : candidates.map((item) => (
              <div key={item.id} className="bg-white p-5 rounded-[1.5rem] shadow-[0_2px_15px_-3px_rgba(0,0,0,0.05)] border border-slate-100 relative flex flex-col gap-4">
                  
                  {/* Top: Badges & TL Info */}
                  <div className="flex justify-between items-start pb-3 border-b border-slate-50">
                      <div className="flex flex-col gap-1.5">
                          <div className="text-[9px] font-black text-indigo-600 uppercase tracking-widest">👑 TL: {item.team_leader}</div>
                          <div className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-1 rounded-md border border-purple-100 w-fit">
                              💻 AG: {item.staff_ref}
                          </div>
                      </div>
                      
                      <div className="flex flex-col items-end gap-1.5">
                          {item.result === 'Sent to HQ' && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-orange-50 text-orange-600 border-orange-100">⏳ Processing</span>}
                          {(item.result === 'PASSED' || item.result === 'Withdraw Requested' || item.result === 'Commission Cleared') && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-green-50 text-green-600 border-green-100">🏥 Medical Fit</span>}
                      </div>
                  </div>

                  {/* Middle: Info */}
                  <div>
                      <h3 className="font-black text-slate-800 uppercase text-lg leading-tight tracking-tight mb-1.5">{item.name}</h3>
                      <div className="flex items-center gap-3 mb-1">
                          <p className="text-blue-600 font-mono font-black text-sm bg-blue-50 px-2 py-0.5 rounded-md">🛂 PP: {item.passport || "N/A"}</p>
                      </div>
                      <p className="text-slate-500 font-bold text-xs flex items-center gap-1.5 mt-2"><Phone size={12}/> {item.mobile}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                       <div className="flex flex-col gap-1">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1"><Briefcase size={10}/> Job</span>
                           <span className="font-black text-slate-800 text-xs uppercase truncate pr-2">{item.job}</span>
                       </div>
                       <div className="flex flex-col gap-1 pl-3 border-l border-slate-200">
                           <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1"><MapPin size={10}/> Dest</span>
                           <span className="font-black text-slate-800 text-xs uppercase">{item.country}</span>
                       </div>
                  </div>

                  {/* Bottom: Date & Actions */}
                  <div className="pt-2 flex flex-col gap-3">
                      <div className="flex justify-between items-center bg-white border border-slate-100 p-3 rounded-xl shadow-sm">
                          <div className="flex flex-col gap-1">
                              <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest">HQ Arrival</span>
                              <span className="font-black text-slate-800 text-sm flex items-center gap-1.5"><Calendar size={14} className="text-blue-500"/> {item.appointment_date || "Not Set"}</span>
                          </div>
                          <div className="flex items-center gap-2">
                              {(item.result === 'Pending' || item.result === 'Sent to HQ') && (
                                  <button onClick={() => { setSelectedCandidate(item); setNewDate(item.appointment_date || ""); setIsScheduleModalOpen(true); }} className="text-blue-600 bg-blue-50 p-2 rounded-lg border border-blue-100 shadow-sm active:scale-95 transition">
                                      <Edit3 size={14}/>
                                  </button>
                              )}
                              {(item.result === 'Pending' || item.result === 'Sent to HQ') && getDateBadge(item.appointment_date)}
                          </div>
                      </div>

                      {item.result === 'Pending' ? (
                          <button onClick={() => handleSendToHQ(item)} className="w-full bg-slate-900 hover:bg-slate-800 text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-slate-900/20 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase">
                              ✈️ Send to HQ
                          </button>
                      ) : item.result === 'Sent to HQ' ? (
                          (currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                              <button onClick={() => handleMarkAsFit(item)} className="w-full bg-[#10b981] hover:bg-[#059669] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-500/20 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase">
                                  <Stethoscope size={16}/> Mark as Medical Fit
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-[2rem] shadow-2xl overflow-hidden my-auto animate-in zoom-in-95 duration-200 border border-slate-200">
                
                {/* 🚀 Solid Dark Header */}
                <div className="bg-slate-900 p-6 flex justify-between items-center text-white">
                    <h3 className="font-black uppercase tracking-widest flex items-center gap-2 text-sm">
                        <Calendar size={18} className="text-blue-400"/> Add New Schedule
                    </h3>
                    <button onClick={() => setIsModalOpen(false)} className="text-slate-300 hover:text-white hover:bg-slate-800 p-2 rounded-full transition"><X size={20}/></button>
                </div>
                
                <form onSubmit={handleAddNewSchedule} className="p-6 md:p-8 space-y-5 bg-white">
                    <div className="space-y-2">
                        <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Customer Name <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <User className="absolute left-4 top-4 text-slate-500" size={18}/>
                            <input required name="name" className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 bg-white transition font-black text-black text-sm uppercase placeholder:text-gray-300 placeholder:font-normal shadow-sm" placeholder="e.g. RAHIM MIA" />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Mobile No <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <Phone className="absolute left-4 top-4 text-slate-500" size={18}/>
                                <input required name="mobile" className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 bg-white transition font-black text-black font-mono text-sm placeholder:text-gray-300 placeholder:font-normal shadow-sm" placeholder="017..." />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Passport No <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <FileText className="absolute left-4 top-4 text-slate-500" size={18}/>
                                <input required name="passport" className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 bg-white transition font-black font-mono text-black text-sm uppercase placeholder:text-gray-300 placeholder:font-normal shadow-sm" placeholder="A1234567" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Destination <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <MapPin className="absolute left-4 top-4 text-slate-500" size={18}/>
                                <select required name="country" value={selectedCountry} onChange={handleCountryChange} className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 font-black text-black outline-none appearance-none cursor-pointer transition text-sm shadow-sm">
                                    {uniqueCountries.map((c:any, i:number) => <option key={i} value={c}>{c}</option>)}
                                </select>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Job Trade <span className="text-red-500">*</span></label>
                            <div className="relative">
                                <Briefcase className="absolute left-4 top-4 text-slate-500" size={18}/>
                                <select required name="job" value={selectedJob} onChange={(e) => setSelectedJob(e.target.value)} className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 font-black text-black outline-none appearance-none cursor-pointer transition text-sm shadow-sm">
                                    {availableJobs.map((j:any, i:number) => <option key={i} value={j.trade}>{j.trade}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[11px] font-black text-slate-800 uppercase tracking-widest ml-1">Expected Arrival Date <span className="text-red-500">*</span></label>
                        <div className="relative">
                            <CalendarClock className="absolute left-4 top-4 text-slate-500" size={18}/>
                            <input type="date" required value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 transition font-black text-black outline-none cursor-pointer text-sm shadow-sm" />
                        </div>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 text-white py-4 mt-6 rounded-2xl font-black shadow-lg shadow-blue-500/30 hover:bg-blue-700 transition uppercase tracking-widest text-sm active:scale-95 flex justify-center items-center gap-2">
                        💾 Save Schedule
                    </button>
                </form>
            </div>
        </div>
      )}

      {/* 🎯 Change Schedule Modal */}
      {isScheduleModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-[2rem] w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-200">
                  
                  {/* 🚀 Solid Dark Header */}
                  <div className="bg-slate-900 p-5 flex justify-between items-center text-white">
                      <h3 className="font-black text-sm uppercase tracking-widest flex items-center gap-2">
                          <CalendarClock size={18} className="text-blue-400"/> Change Date
                      </h3>
                      <button onClick={() => setIsScheduleModalOpen(false)} className="text-slate-300 hover:text-white hover:bg-slate-800 p-2 rounded-full transition"><X size={18}/></button>
                  </div>

                  <form onSubmit={handleUpdateSchedule} className="p-6 md:p-8">
                      <p className="text-xs text-slate-600 font-bold mb-6 leading-relaxed">
                          কাস্টমার <span className="text-indigo-700 font-black uppercase bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200">{selectedCandidate?.name}</span> কবে অফিসে আসবে সেই নতুন তারিখ নির্ধারণ করুন:
                      </p>
                      
                      <div className="mb-8 relative">
                          <Calendar className="absolute left-4 top-4 text-slate-500" size={18}/>
                          <input 
                              type="date" 
                              required
                              value={newDate} 
                              onChange={(e) => setNewDate(e.target.value)} 
                              className="w-full border-2 border-slate-300 pl-12 pr-4 py-3.5 rounded-2xl font-black text-slate-900 bg-white focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 outline-none transition shadow-sm"
                          />
                      </div>

                      <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black text-sm uppercase tracking-widest shadow-lg shadow-blue-500/30 active:scale-95 transition flex justify-center items-center gap-2">
                          <Edit3 size={18}/> Update Schedule
                      </button>
                  </form>
              </div>
          </div>
      )}

    </div>
  );
}