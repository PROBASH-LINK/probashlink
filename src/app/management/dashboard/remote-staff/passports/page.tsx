"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemotePassportsPage() {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchData = useCallback(async () => {
    setLoading(true);
    
    try {
        const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
        const isAdminOrHR = sessionUser.role === "Admin" || sessionUser.role === "HR";
        const sessionUserName = sessionUser.name || sessionUser.username; 

        // ১. রিমোট স্টাফদের লিস্ট বের করা
        let staffQuery = supabase.from('remote_staff_list').select('full_name, team_leader').eq('status', 'Approved');
        
        // 🚀 Team Leader Filter: এডমিন না হলে শুধু নিজের রিমোট স্টাফদের খুঁজবে
        if (!isAdminOrHR) {
            staffQuery = staffQuery.eq('team_leader', sessionUserName);
        }

        const { data: remoteStaffs } = await staffQuery;
        const staffNames = remoteStaffs ? remoteStaffs.map(s => s.full_name) :[];

        // ২. "Sent to HQ" বা এর পরের স্ট্যাটাসের ডাটাগুলো আনা
        if (isAdminOrHR || staffNames.length > 0) {
            let query = supabase
              .from('interview_list')
              .select('*')
              .in('result',['Sent to HQ', 'PASSED', 'Withdraw Requested', 'Commission Cleared']) 
              .order('id', { ascending: false });

            // যদি এডমিন না হয়, শুধু তার টিমের এজেন্টদের ডাটা দেখাবে
            if (!isAdminOrHR) {
                query = query.in('staff_ref', staffNames);
            }

            const { data, error } = await query;
            if (!error && data) {
                setCandidates(data);
            }
        } else {
            setCandidates([]); // যদি টিমে কেউ না থাকে
        }
    } catch (error) {
        console.error("Fetch Error:", error);
    } finally {
        setLoading(false);
    }
  },[]);

  useEffect(() => {
    fetchData();
  },[fetchData]);

  // === ৩. Team Leader / Admin কর্তৃক Medical Fit করার ফাংশন ===
  const handleMarkAsFit = async (candidate: any) => {
    if (!confirm(`Mark ${candidate.name} as Medical Fit?\n\nThis will unlock ৳3000 commission for ${candidate.staff_ref}.`)) return;

    try {
        // ১. স্ট্যাটাস আপডেট করে PASSED করা (কমিশন আনলক)
        const { error: updateError } = await supabase
            .from('interview_list')
            .update({ result: 'PASSED' })
            .eq('id', candidate.id);
            
        if (updateError) throw new Error("Failed to update interview status.");

        // ২. 🚀 পাসপোর্ট কার নামে এসাইন হবে সেটা বের করা (নতুন ফুল-প্রুফ লজিক)
        let targetStaffName = candidate.staff_ref; // ডিফল্ট

        if (candidate.staff_ref) {
            // রিমোট স্টাফের নাম দিয়ে তার অ্যাসাইন করা "টিম লিডার" কে খুঁজবে
            const { data: staffData } = await supabase
                .from('remote_staff_list')
                .select('team_leader')
                .ilike('full_name', candidate.staff_ref)
                .maybeSingle();

            if (staffData && staffData.team_leader) {
                targetStaffName = staffData.team_leader; // 🎯 পাসপোর্ট এন্ট্রি হবে সরাসরি এই টিম লিডারের নামে!
            }
        }

        // ৩. work_categories থেকে ট্রেড অনুযায়ী রেট (Rate) বের করা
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

        // ৪. 🚀 মেইন passport_list টেবিলে রিয়েল রেট ও টিম লিডারের নামসহ এন্ট্রি করে দেওয়া
        const dbPassportData = {
            unique_id: Math.floor(1000 + Math.random() * 9000).toString(),
            name: candidate.name,
            passport_no: candidate.passport || `NOPASS-${Math.floor(Math.random() * 9999)}`,
            mobile: candidate.mobile,
            category: candidate.job,
            staff: targetStaffName, // 🚀 এখানে অ্যাসাইন করা টিম লিডারের নাম বসে যাবে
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
            
            if (insertError) {
                console.error("Insert Error:", insertError);
                throw new Error("Failed to insert into Passport List: " + insertError.message);
            }
        }
        
        toast.success(`✅ Marked as Medical Fit! Passport assigned to ${targetStaffName}.`);
        fetchData();
    } catch (err: any) {
        toast.error("Error: " + err.message);
    }
  };

  // ==========================================
  // RESPONSIVE UI
  // ==========================================
  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      {/* === পেজ হেডার === */}
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">HQ OPERATIONS</p>
            <h1 className="text-2xl md:text-3xl font-black text-black">
                HQ Handover & Passports
            </h1>
        </div>
        <button 
            onClick={fetchData} 
            className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2"
        >
            🔄 Refresh Data
        </button>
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

                              <td className="px-6 py-5 text-center">
                                  {item.result === 'Sent to HQ' && (
                                      <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-orange-50 text-orange-600 border border-orange-100">
                                          ⏳ Processing
                                      </span>
                                  )}
                                  {item.result === 'PASSED' && (
                                      <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-green-50 text-green-600 border border-green-100">
                                          🏥 Medical Fit
                                      </span>
                                  )}
                                  {(item.result === 'Withdraw Requested' || item.result === 'Commission Cleared') && (
                                      <span className="inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest bg-blue-50 text-blue-600 border border-blue-100">
                                          💸 Commissioned
                                      </span>
                                  )}
                              </td>

                              <td className="px-6 py-5 text-center">
                                  {item.result === 'Sent to HQ' ? (
                                      <button 
                                          onClick={() => handleMarkAsFit(item)} 
                                          className="bg-[#25D366] hover:bg-[#1DA851] text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center justify-center gap-1.5 mx-auto"
                                      >
                                          <span>✅</span> Mark as Fit
                                      </button>
                                  ) : (
                                      <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest">
                                          ✓ Processed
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
          MOBILE CARD VIEW (PREMIUM UI)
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
                  
                  {/* Top: HQ Status Badge */}
                  <div className="flex justify-between items-start">
                      {item.result === 'Sent to HQ' && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-orange-50 text-orange-600 border-orange-100">⏳ HQ Processing</span>}
                      {item.result === 'PASSED' && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-green-50 text-green-600 border-green-100">🏥 Medical Fit</span>}
                      {(item.result === 'Withdraw Requested' || item.result === 'Commission Cleared') && <span className="px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border bg-blue-50 text-blue-600 border-blue-100">💸 Commission Processed</span>}
                      
                      <div className="text-[9px] font-black text-purple-700 uppercase tracking-widest bg-purple-50 px-2 py-1 rounded-md border border-purple-100">
                          💻 {item.staff_ref}
                      </div>
                  </div>

                  {/* Middle: Candidate Info */}
                  <div>
                      <h3 className="font-black text-black uppercase text-xl leading-tight tracking-tight mb-1">{item.name}</h3>
                      <p className="text-blue-600 font-mono font-black text-base">🛂 {item.passport}</p>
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
                  {item.result === 'Sent to HQ' && (
                      <div className="mt-1">
                          <button 
                              onClick={() => handleMarkAsFit(item)} 
                              className="w-full bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ✅ Mark as Medical Fit (Unlock Commission)
                          </button>
                      </div>
                  )}
              </div>
          ))}
      </div>

    </div>
  );
}