// ফাইল পাথ: src/app/management/dashboard/work-management/page.tsx
"use client";

import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { Loader2, Search, Briefcase, Save, X, Edit3, Trash2 } from "lucide-react";
import toast, { Toaster } from "react-hot-toast";
import Swal from "sweetalert2";

const KSA_STATUS_OPTIONS = ["In Room", "In Work", "Kafela Done"];
const MANAGER_OPTIONS = ["Shawon", "Subhan"];

export default function WorkManagementPage() {
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any>(null);
  
  const [deliveredPassports, setDeliveredPassports] = useState<any[]>([]);
  const [costsData, setCostsData] = useState<any>({});
  const [searchTerm, setSearchTerm] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedCandidate, setSelectedCandidate] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [jobCost, setJobCost] = useState<number | string>(""); 
  const [otherCost, setOtherCost] = useState<number | string>(""); 

  useEffect(() => {
    const session = localStorage.getItem("currentUser");
    if (session) setCurrentUser(JSON.parse(session));
    fetchData();
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
        // 🎯 লজিক আপডেট: শুধুমাত্র যাদের show_in_work_mgt = true তাদের দেখাবে
        const { data: passports, error } = await supabase.from('passport_list')
            .select('id, name, passport_no, staff, category, amount, due, ksa_status, ksa_status_note, show_in_work_mgt')
            .eq('status', 'Delivered')
            .eq('show_in_work_mgt', true) // এই লজিকটিই ডাটা হাইড করবে
            .order('id', { ascending: false });

        if (error) throw error;

        if (passports) {
            setDeliveredPassports(passports);
            const passportIds = passports.map(p => p.id);
            const { data: costs } = await supabase
                .from('passport_costs')
                .select('*')
                .in('passport_id', passportIds);

            const costMap: any = {};
            if (costs) costs.forEach(c => { costMap[c.passport_id] = c; });
            setCostsData(costMap);
        }
    } catch (error) { console.error(error); }
    setLoading(false);
  }, []);

  const handleQuickUpdate = async (id: number, field: string, value: string) => {
      await supabase.from('passport_list').update({ [field]: value }).eq('id', id);
      fetchData();
  };

  // 🎯 ডিলিট লজিক: এটি ডাটা মুছবে না, শুধু এই পেজ থেকে হাইড করে দেবে
  const handleHideFromPage = async (id: number, name: string) => {
      const result = await Swal.fire({
          title: 'রিমুভ করতে চান?',
          text: `${name}-কে শুধুমাত্র এই লিস্ট থেকে সরিয়ে দেওয়া হবে। মেইন ডাটাবেসে কোনো পরিবর্তন হবে না।`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#d33',
          confirmButtonText: 'হ্যাঁ, সরিয়ে দাও',
          cancelButtonText: 'বাতিল'
      });

      if (result.isConfirmed) {
          const { error } = await supabase.from('passport_list')
              .update({ show_in_work_mgt: false }) // ডাটাবেস থেকে মুছবে না, শুধু হাইড হবে
              .eq('id', id);

          if (!error) {
              toast.success("List updated!");
              fetchData();
          }
      }
  };

  const filteredPassports = deliveredPassports.filter(p => 
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.passport_no.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleOpenModal = (candidate: any) => {
      const computedPaid = Math.max(0, parseFloat(candidate.amount || 0) - parseFloat(candidate.due || 0));
      setSelectedCandidate({ ...candidate, computedPaid });
      const existingCost = costsData[candidate.id] || {};
      setJobCost(existingCost.job_arrangement_cost || "");
      setOtherCost(existingCost.other_costs || "");
      setIsModalOpen(true);
  };

  const handleSaveCosts = async (e: React.FormEvent) => {
      e.preventDefault();
      setSubmitting(true);
      const existingCost = costsData[selectedCandidate.id] || {};
      const newJobCost = parseFloat(jobCost.toString()) || 0;
      const newOtherCost = parseFloat(otherCost.toString()) || 0;

      const totalCost = (existingCost.medical_cost || 0) + (existingCost.takamol_cost || 0) + (existingCost.mofa_police_bmet_cost || 0) + (existingCost.work_visa_cost || 0) + (existingCost.visa_processing_cost || 0) + (existingCost.ticket_cost || 0) + newJobCost + (existingCost.staff_commission || 0) + (existingCost.kafeel_refund || 0) + newOtherCost;
      const grossProfit = selectedCandidate.computedPaid - totalCost;

      const costPayload = { 
          passport_id: selectedCandidate.id, 
          job_arrangement_cost: newJobCost, 
          other_costs: newOtherCost, 
          total_cost: totalCost, 
          gross_profit: grossProfit, 
          updated_by: currentUser?.name || "Admin" 
      };

      if (existingCost.id) {
          await supabase.from('passport_costs').update(costPayload).eq('id', existingCost.id);
      } else {
          await supabase.from('passport_costs').insert([costPayload]);
      }
      toast.success("Costs Saved!");
      setIsModalOpen(false);
      fetchData();
      setSubmitting(false);
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20">
      <Toaster position="top-center" />
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 mb-6">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <h1 className="text-xl font-extrabold text-gray-800 flex items-center gap-2">💼 Work Management</h1>
            <div className="w-full md:w-72 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search..." className="w-full pl-9 pr-4 py-2 bg-gray-100 rounded-xl text-sm outline-none border-transparent focus:border-indigo-500 transition font-medium" />
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        {loading ? (
             <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-600" size={40}/></div>
        ) : (
            <div className="bg-white rounded-2xl shadow-sm border overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-indigo-50/50 text-indigo-800 font-black border-b text-[10px] uppercase tracking-widest">
                        <tr>
                            <th className="px-6 py-4">Candidate & Passport</th>
                            <th className="px-6 py-4">Trade & Staff</th>
                            <th className="px-6 py-4">KSA Status Update</th>
                            <th className="px-6 py-4">Work Costs</th>
                            <th className="px-6 py-4 text-center">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filteredPassports.map((item) => {
                            const costData = costsData[item.id] || {};
                            return (
                                <tr key={item.id} className="hover:bg-gray-50/50 transition">
                                    <td className="px-6 py-4">
                                        <p className="font-extrabold text-gray-800 uppercase">{item.name}</p>
                                        <p className="text-xs text-gray-400 font-mono">🛂 {item.passport_no}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-indigo-600 uppercase text-[10px]">{item.category}</p>
                                        <p className="text-[10px] text-gray-400 font-bold">Staff: {item.staff}</p>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-2">
                                            <select value={item.ksa_status || "In Room"} onChange={(e) => handleQuickUpdate(item.id, 'ksa_status', e.target.value)} className="bg-indigo-50 text-indigo-700 font-bold text-[10px] px-2 py-1 rounded border border-indigo-100 outline-none cursor-pointer">
                                                {KSA_STATUS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                            </select>
                                            <div className="flex items-center gap-1.5">
                                                <span className="text-[9px] font-bold text-gray-400 uppercase">By:</span>
                                                <select value={item.ksa_status_note || ""} onChange={(e) => handleQuickUpdate(item.id, 'ksa_status_note', e.target.value)} className="bg-gray-50 text-gray-600 font-bold text-[10px] px-1.5 py-0.5 rounded border border-gray-200 outline-none cursor-pointer">
                                                    <option value="">Select</option>
                                                    {MANAGER_OPTIONS.map(name => <option key={name} value={name}>{name}</option>)}
                                                </select>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="text-[10px] font-black space-y-0.5">
                                            <p className="text-red-500">C1: {(costData.job_arrangement_cost || 0).toLocaleString()} ৳</p>
                                            <p className="text-orange-600">C2: {(costData.other_costs || 0).toLocaleString()} ৳</p>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <button onClick={() => handleOpenModal(item)} className="p-2 bg-indigo-50 text-indigo-600 rounded-lg border border-indigo-100 hover:bg-indigo-100 transition"><Edit3 size={16}/></button>
                                            <button onClick={() => handleHideFromPage(item.id, item.name)} className="p-2 bg-red-50 text-red-600 rounded-lg border border-red-100 hover:bg-red-100 transition" title="Remove from list only"><Trash2 size={16}/></button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        )}
      </div>

      {isModalOpen && selectedCandidate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 p-6 space-y-5">
                  <div className="flex justify-between items-center mb-2">
                      <h3 className="font-black text-sm uppercase tracking-widest text-indigo-600">Work Costs Setup</h3>
                      <button onClick={() => setIsModalOpen(false)}><X size={20}/></button>
                  </div>
                  <div className="space-y-4">
                      <div>
                          <label className="text-[10px] font-black text-red-600 uppercase mb-1 block">কাজের খরচ ১ (Job Arrangement)</label>
                          <input type="number" value={jobCost} onChange={(e) => setJobCost(e.target.value)} className="w-full border-2 border-red-100 p-3 rounded-xl outline-none focus:border-red-400 font-black text-red-700 bg-red-50/50" placeholder="0" />
                      </div>
                      <div>
                          <label className="text-[10px] font-black text-orange-600 uppercase mb-1 block">কাজের খরচ ২ (Other Misc. Cost)</label>
                          <input type="number" value={otherCost} onChange={(e) => setOtherCost(e.target.value)} className="w-full border-2 border-orange-100 p-3 rounded-xl outline-none focus:border-orange-400 font-black text-orange-700 bg-orange-50/50" placeholder="0" />
                      </div>
                  </div>
                  <button onClick={handleSaveCosts} disabled={submitting} className="w-full bg-indigo-600 text-white py-4 rounded-xl font-black uppercase tracking-widest text-xs shadow-lg active:scale-95 transition">
                      {submitting ? "SAVING..." : "SAVE COSTS"}
                  </button>
              </div>
          </div>
      )}
    </div>
  );
}