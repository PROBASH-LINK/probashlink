"use client";
import { completeRemoteStaffAction } from "@/lib/remote-staff/client";
import type { InterviewCandidate } from '../remote-types';
import { useRemoteInterviews } from '../use-remote-interviews';
import toast, { Toaster } from "react-hot-toast";
import { Loader2 } from "lucide-react";

export default function RemotePassportsPage() {
  const {rows: candidates, loading, unavailable, canAct, refresh} = useRemoteInterviews('handover');
  const emptyMessage = unavailable ? 'HQ handovers are unavailable.' : 'No matching handovers are visible to your account.';

  const handleMarkAsFit = async (candidate: InterviewCandidate) => {
    if (!canAct) return;
    if (!confirm(`Mark ${candidate.name} as Medical Fit?\n\nThis will unlock ৳3000 commission for ${candidate.staff_ref}. A notification may be queued.`)) return;

    try {
        const notification = await completeRemoteStaffAction('medical-fit', candidate.id);
        toast.success('Medical FIT confirmed.');
        if (notification !== 'accepted') toast('WhatsApp: ' + notification);
        refresh();

    } catch (err) {
        toast.error("Error: " + (err instanceof Error ? err.message : 'The operation could not be confirmed. Please retry.'));
    }
  };

  return (
    <div className="w-full animate-in fade-in duration-500 pb-20 font-sans">
      <Toaster position="top-center" />
      
      <div className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">HQ OPERATIONS</p>
            <h1 className="text-2xl md:text-3xl font-black text-black">
                HQ Handover & Passports
            </h1>
            <p className="mt-1 text-sm text-slate-600">Scheduling and editing are unavailable until an interview can be linked to a verified agency and applicant.</p>
        </div>
        <div className="flex flex-col md:flex-row gap-3 w-full md:w-auto">
            <button 
                onClick={refresh}
                className="w-full md:w-auto bg-white border border-slate-200 text-slate-600 px-6 py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-sm hover:bg-slate-50 transition active:scale-95 flex items-center justify-center gap-2"
            >
                🔄 Refresh Data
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
                          <tr><td colSpan={6} className="p-10 text-center text-slate-400 font-black tracking-widest uppercase">{emptyMessage}</td></tr>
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
                                      {item.result === 'Sent to HQ' ? (canAct ? (
                                          <button 
                                              onClick={() => handleMarkAsFit(item)} 
                                              className="bg-[#25D366] hover:bg-[#1DA851] text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition shadow-md active:scale-95 flex items-center justify-center gap-1.5"
                                          >
                                              <span>✅</span> Mark Fit
                                          </button>
                                      ) : <span>Admin action required</span>) : (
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
                  <p className="text-slate-500 font-black text-sm uppercase tracking-widest">{emptyMessage}</p>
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
                      {item.result === 'Sent to HQ' ? (canAct ? (
                          <button 
                              onClick={() => handleMarkAsFit(item)} 
                              className="flex-1 bg-[#25D366] hover:bg-[#1DA851] text-white py-3.5 rounded-xl text-center text-xs font-black shadow-lg shadow-green-200 flex justify-center items-center gap-2 active:scale-95 transition tracking-widest uppercase"
                          >
                              ✅ Mark as Fit
                          </button>
                      ) : <span>Admin action required</span>) : (
                          <div className="flex-1 bg-slate-50 border border-slate-100 text-slate-400 py-3.5 rounded-xl text-center text-[10px] font-black uppercase tracking-widest flex items-center justify-center">
                              ✓ Already Processed
                          </div>
                      )}
                  </div>
              </div>
          ))}
      </div>
    </div>
  );
}