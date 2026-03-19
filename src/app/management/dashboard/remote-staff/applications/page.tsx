"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemoteApplicationsPage() {
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // ==========================================
  // ১. LOGIC & DATA FETCHING
  // ==========================================
  const fetchApplications = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('remote_staff_list')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) setApplications(data);
    setLoading(false);
  },[]);

  useEffect(() => {
    fetchApplications();
  }, [fetchApplications]);

  const handleApproveStaff = async (staff: any) => {
    if (!confirm(`Are you sure you want to approve ${staff.full_name} as a Remote Staff?`)) return;

    try {
      // 1. Update Status
      await supabase.from('remote_staff_list').update({ status: 'Approved' }).eq('id', staff.id);

      // 2. Create User in staff_list
      const username = staff.full_name.replace(/\s/g, '').toLowerCase() + Math.floor(100 + Math.random() * 900);
      const defaultPassword = "password123";
      
      // Use whatsapp_number or phone_number depending on the DB version
      const phoneToSave = staff.whatsapp_number || staff.phone_number || "";

      const { error: insertError } = await supabase.from('staff_list').insert({
        name: staff.full_name,
        username: username,
        phone: phoneToSave,
        password: defaultPassword,
        role: 'Remote Staff'
      });

      if (insertError) throw insertError;

      toast.success(`Approved! Username: ${username}, Pass: ${defaultPassword}`, { duration: 6000 });
      fetchApplications();
    } catch (err: any) {
      toast.error("Error: " + err.message);
    }
  };

  const handleRejectStaff = async (id: number) => {
    if (!confirm("Are you sure you want to reject this application?")) return;
    await supabase.from('remote_staff_list').update({ status: 'Rejected' }).eq('id', id);
    toast.success("Application Rejected");
    fetchApplications();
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
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">REMOTE STAFF MANAGEMENT</p>
            <h1 className="text-2xl md:text-3xl font-black text-slate-800">
                New Applications
            </h1>
        </div>
        <button 
            onClick={fetchApplications} 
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
              <h2 className="text-sm font-black text-slate-800 uppercase tracking-widest">Application List</h2>
          </div>
          <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white text-slate-400 font-black border-b border-slate-100 text-[10px] uppercase tracking-widest">
                      <tr>
                          <th className="px-6 py-5 w-16 text-center">SL</th>
                          <th className="px-6 py-5">Applicant Info</th>
                          <th className="px-6 py-5">Education & Location</th>
                          <th className="px-6 py-5 text-center">Status</th>
                          <th className="px-6 py-5 text-center">Action</th>
                      </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                      {loading ? (
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase animate-pulse"><Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-600 mb-2" /> Loading...</td></tr>
                      ) : applications.length === 0 ? (
                          <tr><td colSpan={5} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">No applications found.</td></tr>
                      ) : applications.map((item, index) => (
                          <tr key={item.id} className="hover:bg-slate-50 transition duration-150">
                              <td className="px-6 py-5 text-slate-300 font-mono font-black text-center">{index + 1}</td>
                              
                              <td className="px-6 py-5">
                                  <div className="flex flex-col">
                                      <span className="font-black text-slate-800 uppercase">{item.full_name}</span>
                                      <span className="text-xs font-mono font-bold text-blue-600 mt-0.5">📱 {item.whatsapp_number || item.phone_number}</span>
                                      {item.mobile_number && <span className="text-[10px] font-bold text-slate-400 mt-0.5">Alt: {item.mobile_number}</span>}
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
                                  <span className={`inline-flex px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border shadow-sm ${item.status === 'Approved' ? 'bg-green-50 text-green-600 border-green-100' : item.status === 'Rejected' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-yellow-50 text-yellow-600 border-yellow-100'}`}>
                                      {item.status}
                                  </span>
                              </td>

                              <td className="px-6 py-5 text-center">
                                  {item.status === 'Pending' ? (
                                      <div className="flex justify-center gap-2">
                                          <button onClick={() => handleApproveStaff(item)} className="bg-green-500 hover:bg-green-600 text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95">Approve</button>
                                          <button onClick={() => handleRejectStaff(item.id)} className="bg-red-50 hover:bg-red-100 text-red-600 px-5 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition active:scale-95">Reject</button>
                                      </div>
                                  ) : (
                                      <span className="text-[10px] font-bold text-slate-300 uppercase tracking-widest">Processed</span>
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
          ) : applications.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center gap-3 opacity-50 bg-white rounded-[2rem] border border-slate-100 border-dashed">
                  <span className="text-5xl mb-2">📭</span>
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">No Applications</p>
              </div>
          ) : applications.map((item) => (
              <div key={item.id} className="bg-white p-6 rounded-[2rem] shadow-lg shadow-slate-200/20 border border-slate-100 relative flex flex-col gap-4">
                  
                  {/* Top: Status Badge & Date */}
                  <div className="flex justify-between items-start">
                      <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-widest shadow-sm border ${item.status === 'Approved' ? 'bg-green-50 text-green-700 border-green-100' : item.status === 'Rejected' ? 'bg-red-50 text-red-700 border-red-100' : 'bg-yellow-50 text-yellow-700 border-yellow-100'}`}>
                          {item.status}
                      </span>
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

                  {/* Action Buttons */}
                  {item.status === 'Pending' && (
                      <div className="grid grid-cols-2 gap-3 mt-1">
                          <button 
                              onClick={() => handleApproveStaff(item)} 
                              className="bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ✅ Approve
                          </button>
                          <button 
                              onClick={() => handleRejectStaff(item.id)} 
                              className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 py-3.5 rounded-xl text-center text-xs font-black flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ❌ Reject
                          </button>
                      </div>
                  )}
              </div>
          ))}
      </div>

    </div>
  );
}