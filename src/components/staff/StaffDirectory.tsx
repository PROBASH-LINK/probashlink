"use client";

import { useState, useId, type ChangeEvent, type FormEvent } from "react";
import {useQuery,useQueryClient} from '@tanstack/react-query';
import { supabase } from "@/lib/supabase";
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";

type StaffRow={id:number;name:string;department:string;phone:string;username:string;role:string;on_ad:boolean|null};
function staffRow(value:Record<string,unknown>):StaffRow{return {id:Number(value.id),name:String(value.name??''),department:String(value.department??''),phone:String(value.phone??''),username:String(value.username??''),role:String(value.role??''),on_ad:typeof value.on_ad==='boolean'?value.on_ad:null};}
export type StaffDirectoryAdapter={load:()=>Promise<Record<string,unknown>[]>;readOnly:true};
export default function StaffDirectory({workspace}:{workspace?:StaffDirectoryAdapter}) {

  const masterDepartments =[
    "Management", "Administration", "Visa Processing", "Marketing",
    "HR & Accounts", "IT & Technical", "Support", "Operations"
  ].sort();

  // === স্টেটস ===
  const[isModalOpen, setIsModalOpen] = useState(false);

  // === Pagination State ===
  const[currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const[formData, setFormData] = useState({
    name: "", department: "", phone: "", username: "", password: "", role: "Staff"
  });

  // === ১. ডাটাবেস থেকে স্টাফ লিস্ট আনা ===
  const instance=useId(),cache=useQueryClient(),queryKey=['staff-directory',instance,!!workspace] as const;
  const query=useQuery({queryKey,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{if(workspace)return (await workspace.load()).map(staffRow);const {data,error}=await supabase.from('staff_list').select('id,name,department,phone,username,role,on_ad').order('id',{ascending:true}).abortSignal(signal);if(error)throw error;return (data??[]).map(staffRow);}});
  const staffList=query.data??[],loading=query.isFetching,workspaceError=query.isError;
  const fetchStaff=()=>query.refetch();
  const setStaffList=(update:(rows:StaffRow[])=>StaffRow[])=>cache.setQueryData<StaffRow[]>(queryKey,previous=>update(previous??[]));

  const handleInputChange = (e: ChangeEvent<HTMLInputElement|HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData({ ...formData,[name]: value });
  };

  // === ২. নতুন স্টাফ সেভ করা ===
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if(workspace?.readOnly){toast.error('Staff changes are unavailable in this preview.');return;}

    const { error } = await supabase
      .from('staff_list')
      .insert([formData])
      .select('id,name,department,phone,username,role,on_ad');

    if (error) {
      toast.error("Error: " + error.message);
    } else {
      toast.success("New Staff Member Created Successfully!");
      fetchStaff(); // টেবিল রিফ্রেশ
      setIsModalOpen(false);
      setFormData({ name: "", department: "", phone: "", username: "", password: "", role: "Staff" });
    }
  };



  // === 🚀 8. ON AD / OFF AD টগল ফাংশন ===
  const toggleAdStatus = async (id: number, currentStatus: boolean|null) => {
    if(workspace?.readOnly){toast.error('Staff changes are unavailable in this preview.');return;}
    try {
      // যদি ডাটাবেসে null থাকে, তবে true ধরে উল্টে false করবে
      const newStatus = currentStatus === false ? true : false;

      // UI তে সাথে সাথে আপডেট দেখানোর জন্য Optimistic Update
      setStaffList(prev => prev.map(s => s.id === id ? { ...s, on_ad: newStatus } : s));

      const { error } = await supabase
        .from('staff_list')
        .update({ on_ad: newStatus })
        .eq('id', id);

      if (error) throw error;

      toast.success(`Lead distribution turned ${newStatus ? 'ON' : 'OFF'}!`);
    } catch (err) {
      toast.error(err instanceof Error?err.message:"Staff update failed.");
      fetchStaff(); // এরর হলে আবার অরিজিনাল ডাটা নিয়ে আসবে
    }
  };

  // রোল অনুযায়ী কালার কোড
  const getRoleBadgeColor = (role: string) => {
    switch(role) {
        case 'Admin': return 'bg-surface-purple-100 text-ink-purple-700 border-line-purple-200';
        case 'HR': return 'bg-surface-orange-100 text-ink-orange-700 border-line-orange-200';
        default: return 'bg-surface-blue-50 text-ink-blue-600 border-line-blue-200';
    }
  };

  // === 🚀 Sorting Logic: ON AD প্রথম সিরিয়ালে, তারপর OFF AD ===
  const sortedStaffList = [...staffList].sort((a, b) => {
    const aIsOn = a.on_ad !== false;
    const bIsOn = b.on_ad !== false;

    if (aIsOn && !bIsOn) return -1; // a (ON) আগে আসবে
    if (!aIsOn && bIsOn) return 1;  // b (ON) আগে আসবে
    return a.id - b.id; // যদি দুটোরই স্ট্যাটাস সেম হয়, তাহলে ID অনুযায়ী সাজানো থাকবে
  });

  // === Pagination Logic ===
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentStaff = sortedStaffList.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(sortedStaffList.length / itemsPerPage);

  const handleNextPage = () => {
    if (currentPage < totalPages) setCurrentPage(prev => prev + 1);
  };

  const handlePrevPage = () => {
    if (currentPage > 1) setCurrentPage(prev => prev - 1);
  };

  if(workspace && workspaceError)return <div role="alert" className="p-8"><p>Could not load staff. Please try again.</p><button disabled={loading} onClick={()=>void fetchStaff()}>Try again</button></div>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans">
      <Toaster position="top-center" />

      {/* Header Section */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
            <div className="w-full md:w-auto">
                <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold tracking-widest mb-1">Administration</p>
                <h1 className="text-xl md:text-2xl font-bold text-ink-gray-800">
                    Staff Management <span className="bg-surface-blue-100 text-ink-blue-700 px-2 py-0.5 rounded-full text-xs align-middle ml-1">{workspace && loading ? '…' : staffList.length}</span>
                </h1>
            </div>

            <button
                onClick={() => setIsModalOpen(true)}
                disabled={workspace?.readOnly}
                className="w-full md:w-auto bg-action-blue-600 text-white px-5 py-2.5 rounded-xl font-bold hover:bg-blue-700 shadow-lg transition flex items-center justify-center gap-2 active:scale-95 transform"
            >
                <span className="text-xl leading-none">+</span> Add New Staff
            </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto w-full px-4">

        {/* Loading State */}
        {loading && <div className="text-center py-20 text-ink-gray-500 animate-pulse font-medium">Loading Employee Database...</div>}

        {/* === Desktop Table View (Hidden on Mobile) === */}
        {!loading && (
            <div className="hidden md:block bg-surface-white rounded-xl shadow-sm border border-line-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-ink-gray-600 whitespace-nowrap">
                        <thead className="bg-surface-gray-50 text-ink-gray-800 font-bold border-b text-xs uppercase tracking-wide">
                            <tr>
                                <th className="px-6 py-4 w-12 text-center">ID</th>
                                <th className="px-6 py-4">Employee Name</th>
                                <th className="px-6 py-4">Department</th>
                                <th className="px-6 py-4">Login User</th>
                                <th className="px-6 py-4 text-center">Role</th>
                                <th className="px-6 py-4 text-center">Lead Assign</th>
                                <th className="px-6 py-4 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line-gray-100">
                            {currentStaff.map((staff, index) => (
                                <tr key={staff.id} className="hover:bg-surface-blue-50 transition group">
                                    <td className="px-6 py-4 text-center text-ink-gray-600 font-bold">
                                        #{indexOfFirstItem + index + 1}
                                    </td>
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col">
                                            <span className="font-bold text-ink-gray-900">{staff.name}</span>
                                            <span className="text-xs text-ink-gray-600">{staff.phone}</span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className="bg-surface-gray-100 px-2 py-1 rounded text-xs font-semibold text-ink-gray-600">{staff.department}</span>
                                    </td>
                                    <td className="px-6 py-4 font-mono text-ink-blue-700 font-bold text-xs tracking-wider">
                                        {staff.username}
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <span className={`px-3 py-1 rounded-full text-xs print:text-[10px] font-bold border ${getRoleBadgeColor(staff.role)}`}>
                                            {staff.role}
                                        </span>
                                    </td>
                                    {/* 🚀 On/Off Ad Toggle Desktop */}
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex flex-col items-center gap-1">
                                            <button
                                                disabled={workspace?.readOnly}
                                                onClick={() => toggleAdStatus(staff.id, staff.on_ad)}
                                                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none shadow-inner ${staff.on_ad !== false ? 'bg-green-500' : 'bg-surface-gray-300'}`}
                                            >
                                                <span className={`inline-block h-3 w-3 transform rounded-full bg-surface-white transition-transform shadow-sm ${staff.on_ad !== false ? 'translate-x-5' : 'translate-x-1'}`} />
                                            </button>
                                            <span className={`text-xs print:text-[8px] font-black uppercase tracking-widest ${staff.on_ad !== false ? 'text-ink-green-700' : 'text-ink-gray-600'}`}>
                                                {staff.on_ad !== false ? 'ON AD' : 'OFF AD'}
                                            </span>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">

                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        )}

        {/* === Mobile Card View (Visible on Mobile) === */}
        <div className="md:hidden flex flex-col gap-4 mb-4">
            {currentStaff.map((staff) => (
                <div key={staff.id} className="bg-surface-white p-5 rounded-2xl shadow-sm border border-line-gray-100 relative overflow-hidden">
                    <div className="flex justify-between items-start mb-4">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-white ${staff.role === 'Admin' ? 'bg-purple-600' : 'bg-blue-600'}`}>
                                {staff.name.charAt(0)}
                            </div>
                            <div>
                                <h3 className="font-bold text-ink-gray-800 text-sm uppercase">{staff.name}</h3>
                                <p className="text-xs text-ink-gray-500 font-mono">{staff.phone}</p>
                            </div>
                        </div>
                        <span className={`px-2 py-1 rounded text-xs print:text-[10px] font-bold border ${getRoleBadgeColor(staff.role)}`}>
                            {staff.role}
                        </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs mb-4">
                        <div className="bg-surface-gray-50 p-2.5 rounded-lg border border-line-gray-100">
                            <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold mb-1">Department</p>
                            <p className="font-bold text-ink-gray-700">{staff.department}</p>
                        </div>
                        <div className="bg-surface-gray-50 p-2.5 rounded-lg border border-line-gray-100">
                            <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-bold mb-1">Username</p>
                            <p className="font-mono font-bold text-ink-blue-700">{staff.username}</p>
                        </div>
                    </div>

                    {/* 🚀 On/Off Ad Toggle Mobile */}
                    <div className="flex justify-between items-center bg-surface-gray-50 p-3 rounded-xl border border-line-gray-100 mb-4">
                        <span className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase tracking-widest">Lead Distribution</span>
                        <div className="flex items-center gap-2">
                            <span className={`text-xs print:text-[10px] font-black uppercase tracking-widest ${staff.on_ad !== false ? 'text-ink-green-700' : 'text-ink-gray-600'}`}>
                                {staff.on_ad !== false ? 'ON' : 'OFF'}
                            </span>
                            <button
                                disabled={workspace?.readOnly}
                                                onClick={() => toggleAdStatus(staff.id, staff.on_ad)}
                                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none shadow-inner ${staff.on_ad !== false ? 'bg-green-500' : 'bg-surface-gray-300'}`}
                            >
                                <span className={`inline-block h-4 w-4 transform rounded-full bg-surface-white transition-transform shadow-sm ${staff.on_ad !== false ? 'translate-x-6' : 'translate-x-1'}`} />
                            </button>
                        </div>
                    </div>


                </div>
            ))}
             {!loading && staffList.length === 0 && (
                <div className="text-center py-10 text-ink-gray-600">No staff members found.</div>
            )}
        </div>

        {/* === Pagination Controls === */}
        {staffList.length > 0 && (
          <div className="flex justify-center items-center gap-4 mt-6 mb-10">
            <button
              onClick={handlePrevPage}
              disabled={currentPage === 1}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === 1
                  ? "bg-surface-gray-200 text-ink-gray-600 cursor-not-allowed"
                  : "bg-surface-white text-ink-gray-700 hover:bg-surface-gray-100 border"
              }`}
            >
              Previous
            </button>

            <span className="text-sm font-medium text-ink-gray-600">
              Page {currentPage} of {totalPages}
            </span>

            <button
              onClick={handleNextPage}
              disabled={currentPage === totalPages}
              className={`px-4 py-2 rounded-lg text-sm font-bold shadow transition ${
                currentPage === totalPages
                  ? "bg-surface-gray-200 text-ink-gray-600 cursor-not-allowed"
                  : "bg-surface-white text-ink-gray-700 hover:bg-surface-gray-100 border"
              }`}
            >
              Next
            </button>
          </div>
        )}

      </div>

      {/* === Modal Form === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-surface-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in duration-200">
                <div className="bg-[#0f172a] p-5 text-white flex justify-between items-center">
                    <div>
                        <p className="text-xs print:text-[10px] text-ink-gray-400 uppercase font-bold tracking-widest">Database Entry</p>
                        <h2 className="font-bold text-lg">Register New Employee</h2>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="bg-white/10 hover:bg-white/20 w-8 h-8 rounded-full flex items-center justify-center transition text-sm">✕</button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-5 bg-surface-gray-50">

                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-ink-gray-500 uppercase mb-1">Full Name</label>
                            <input required name="name" value={formData.name} onChange={handleInputChange} type="text" className="w-full px-4 py-3 border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-surface-white transition" placeholder="e.g. Md. Rahim" />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-bold text-ink-gray-500 uppercase mb-1">Mobile</label>
                                <input required name="phone" value={formData.phone} onChange={handleInputChange} type="text" className="w-full px-4 py-3 border border-line-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 bg-surface-white transition" placeholder="01xxxxxxxxx" />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-ink-gray-500 uppercase mb-1">Department</label>
                                <select name="department" value={formData.department} onChange={handleInputChange} className="w-full px-4 py-3 border border-line-gray-200 rounded-xl bg-surface-white outline-none focus:ring-2 focus:ring-blue-500 transition cursor-pointer">
                                    <option value="">Select Dept.</option>
                                    {masterDepartments.map((d, i) => <option key={i} value={d}>{d}</option>)}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Login Credentials Box */}
                    <div className="bg-surface-blue-50/50 p-5 rounded-xl border border-line-blue-100">
                        <div className="flex items-center gap-2 mb-4 border-b border-line-blue-100 pb-2">
                            <span className="text-ink-blue-700">🔐</span>
                            <p className="text-xs font-bold text-ink-blue-800 uppercase tracking-wider">Access Credentials</p>
                        </div>

                        <div className="grid grid-cols-2 gap-4 mb-4">
                            <div>
                                <label className="block text-xs print:text-[10px] font-bold text-ink-gray-500 mb-1 uppercase">Username</label>
                                <input required name="username" value={formData.username} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border border-line-blue-100 rounded-lg bg-surface-white outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm" placeholder="unique_id" />
                            </div>
                            <div>
                                <label className="block text-xs print:text-[10px] font-bold text-ink-gray-500 mb-1 uppercase">Password</label>
                                <input required name="password" value={formData.password} onChange={handleInputChange} type="text" className="w-full px-3 py-2 border border-line-blue-100 rounded-lg bg-surface-white outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm" placeholder="********" />
                            </div>
                        </div>

                        <div>
                             <label className="block text-xs print:text-[10px] font-bold text-ink-gray-500 mb-1 uppercase">Permission Role</label>
                             <select name="role" value={formData.role} onChange={handleInputChange} className="w-full px-3 py-2 border border-line-blue-100 rounded-lg bg-surface-white outline-none focus:ring-2 focus:ring-blue-500 text-sm cursor-pointer">
                                <option value="Staff">Staff (Standard Access)</option>
                                <option value="HR">HR (Managerial Access)</option>
                                <option value="Admin">Admin (Full Control)</option>
                             </select>
                        </div>
                    </div>

                    <button type="submit" className="w-full bg-action-blue-600 text-white py-4 rounded-xl font-bold hover:bg-blue-700 transition shadow-lg active:scale-95 transform uppercase tracking-wide text-sm">
                        Create Account
                    </button>
                </form>
            </div>
        </div>
      )}
    </div>
  );
}
