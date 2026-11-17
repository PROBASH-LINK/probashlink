"use client";

import { useState, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import { Building2, Search, Edit2, Plus, X, Loader2 } from "lucide-react";
import toast from "react-hot-toast";

interface ProcessingOffice {
  id: number;
  serial_no: number;
  name: string;
  license_no: string;
  contact_person: string;
  contact_phone: string;
  processing_fee: number;
  embassy_day: string;
  country: string;
  status: string;
}

function officeRow(row:Record<string,unknown>):ProcessingOffice{const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1)throw Error('INVALID_OFFICE');return {id,serial_no:Number(row.serial_no??0),name:String(row.name??''),license_no:String(row.license_no??''),contact_person:String(row.contact_person??''),contact_phone:String(row.contact_phone??''),processing_fee:Number(row.processing_fee??0),embassy_day:String(row.embassy_day??''),country:String(row.country??''),status:String(row.status??'')};}

const DAYS_OF_WEEK = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

export default function ProcessingOfficesPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);

  const [formData, setFormData] = useState({
    serial_no: 1,
    name: "",
    license_no: "",
    contact_person: "",
    contact_phone: "",
    processing_fee: "",
    embassy_day: "Sunday",
    status: "Active"
  });

  const instance=useId();
  const query=useQuery({queryKey:['processing_offices',instance,workspace?.company??null,!!workspace],retry:false,refetchOnWindowFocus:false,queryFn:async({signal}):Promise<ProcessingOffice[]>=>{
    if(workspace){const rows=await workspace.load('processing_offices');return rows.map(officeRow);}
    const {data,error}=await supabase.from('processing_offices').select('*').order('serial_no',{ascending:true}).order('id',{ascending:true}).abortSignal(signal);
    if(error)throw error;return (data??[]).map(officeRow);
  }});
  const offices=query.data??[],loading=query.isFetching,loadError=query.isError?'Could not load records. Please retry.':'';
  const fetchOffices=()=>query.refetch();

  const openAddModal = () => {
    if(workspace?.readOnly)return;
    const nextSerial = offices.length > 0 ? Math.max(...offices.map(o => o.serial_no || 0)) + 1 : 1;
    setFormData({
      serial_no: nextSerial,
      name: "",
      license_no: "",
      contact_person: "",
      contact_phone: "",
      processing_fee: "",
      embassy_day: "Sunday",
      status: "Active"
    });
    setIsEditMode(false);
    setCurrentEditId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: ProcessingOffice) => {
    if(workspace?.readOnly)return;
    setFormData({
      serial_no: item.serial_no || 1,
      name: item.name,
      license_no: item.license_no || "",
      contact_person: item.contact_person || "",
      contact_phone: item.contact_phone || "",
      processing_fee: String(item.processing_fee || ""),
      embassy_day: item.embassy_day || "Sunday",
      status: item.status || "Active"
    });
    setIsEditMode(true);
    setCurrentEditId(item.id);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(workspace?.readOnly)return;
    if (!formData.name.trim()) {
      toast.error("অনুগ্রহ করে অফিসের নাম লিখুন!");
      return;
    }

    const payload = {
      serial_no: Number(formData.serial_no) || 1,
      name: formData.name.trim().toUpperCase(),
      license_no: formData.license_no.trim().toUpperCase(),
      contact_person: formData.contact_person.trim(),
      contact_phone: formData.contact_phone.trim(),
      processing_fee: parseFloat(formData.processing_fee) || 0,
      embassy_day: formData.embassy_day,
      country: "Saudi Arabia",
      status: formData.status
    };

    if (isEditMode && currentEditId !== null) {
      const { error } = await supabase
        .from("processing_offices")
        .update(payload)
        .eq("id", currentEditId);

      if (error) toast.error("আপডেট ব্যর্থ হয়েছে: " + error.message);
      else toast.success("অফিস সফলভাবে আপডেট হয়েছে!");
    } else {
      const { error } = await supabase
        .from("processing_offices")
        .insert([payload]);

      if (error) toast.error("যোগ করতে ব্যর্থ হয়েছে: " + error.message);
      else toast.success("নতুন অফিস সফলভাবে যোগ হয়েছে!");
    }

    fetchOffices();
    setIsModalOpen(false);
  };



  const filteredOffices = offices.filter(o =>
    o.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (o.contact_person && o.contact_person.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (o.contact_phone && o.contact_phone.includes(searchTerm)) ||
    (o.license_no && o.license_no.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  if(loadError)return <div role="alert" className="p-6"><p>{loadError}</p><button onClick={fetchOffices}>Try again</button></div>;
  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-gray-50 pb-20 font-sans">

      {/* Header */}
      <div className="bg-surface-white shadow-sm border-b sticky top-0 z-20 px-4 py-4 mb-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
          <div>
            <p className="text-ink-gray-600 text-xs print:text-[10px] uppercase font-black tracking-widest mb-0.5 flex items-center gap-1">
              <Building2 size={12} /> System Configuration
            </p>
            <h2 className="text-xl md:text-2xl font-black text-ink-gray-800 flex items-center gap-2">
              Processing Offices
              <span className="text-xs font-bold bg-surface-blue-100 text-ink-blue-700 px-2 py-0.5 rounded-full">{offices.length}</span>
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row w-full md:w-auto gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-gray-600" size={16} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search office, RL, contact..."
                className="w-full border bg-surface-gray-50 pl-10 pr-4 py-2.5 rounded-xl text-sm font-semibold outline-none focus:ring-2 focus:ring-blue-500 transition shadow-sm"
              />
            </div>
            <button
              disabled={workspace?.readOnly} onClick={openAddModal}
              className="bg-action-blue-600 text-white px-5 py-2.5 rounded-xl text-sm font-bold hover:bg-blue-700 shadow-md transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
            >
              <Plus size={16} /> Add Office
            </button>
          </div>
        </div>
      </div>

      {/* Content Area */}
      <div className="max-w-7xl mx-auto w-full px-4">
        {loading ? (
          <div className="text-center py-20 flex flex-col items-center gap-3 text-ink-blue-700">
            <Loader2 className="animate-spin" size={40} />
            <span className="font-bold text-sm">Loading Offices...</span>
          </div>
        ) : filteredOffices.length === 0 ? (
          <div className="text-center py-16 bg-surface-white rounded-3xl border border-dashed border-line-gray-200 text-ink-slate-600 shadow-sm font-bold text-xs uppercase tracking-widest">
            No processing offices found.
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-gray-200 overflow-hidden">
              <table className="w-full text-left text-sm text-ink-gray-600 whitespace-nowrap">
                <thead className="bg-surface-gray-50 text-ink-gray-800 font-black border-b text-xs print:text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-4 w-12 text-center">SL</th>
                    <th className="px-5 py-4">Office Name</th>
                    <th className="px-5 py-4">License / RL</th>
                    <th className="px-5 py-4">Contact Person</th>
                    <th className="px-5 py-4">Phone Number</th>
                    <th className="px-5 py-4 text-center">Embassy Day</th>
                    <th className="px-5 py-4 text-right">Fee (BDT)</th>
                    <th className="px-5 py-4 text-center">Status</th>
                    <th className="px-5 py-4 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-gray-100">
                  {filteredOffices.map((office) => (
                    <tr key={office.id} className="hover:bg-surface-blue-50/30 transition">
                      <td className="px-5 py-4 text-center font-bold text-ink-gray-600">
                        {office.serial_no || "-"}
                      </td>
                      <td className="px-5 py-4 font-black text-ink-gray-900 uppercase">
                        {office.name}
                      </td>
                      <td className="px-5 py-4">
                        <span className="bg-surface-slate-100 text-ink-slate-700 px-2 py-0.5 rounded text-xs font-bold border border-line-slate-200">
                          {office.license_no || "N/A"}
                        </span>
                      </td>
                      <td className="px-5 py-4 font-bold text-ink-gray-700">
                        {office.contact_person || "-"}
                      </td>
                      <td className="px-5 py-4 font-mono font-bold text-ink-blue-700 text-xs">
                        {office.contact_phone || "-"}
                      </td>
                      <td className="px-5 py-4 text-center">
                        <span className="bg-surface-purple-50 text-ink-purple-700 px-3 py-1 rounded-full text-xs font-black border border-line-purple-200">
                          {office.embassy_day || "Sunday"}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right font-black text-ink-gray-900">
                        {Number(office.processing_fee || 0).toLocaleString()} ৳
                      </td>
                      <td className="px-5 py-4 text-center">
                        <span className={`px-2.5 py-1 rounded text-xs print:text-[10px] font-black uppercase tracking-widest border ${
                          office.status === 'Active' ? 'bg-surface-emerald-50 text-ink-emerald-700 border-line-emerald-200' : 'bg-surface-gray-100 text-ink-gray-500'
                        }`}>
                          {office.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-center">
                        <div className="flex justify-center gap-2">
                          <button
                            disabled={workspace?.readOnly} onClick={() => openEditModal(office)}
                            className="p-2 bg-surface-gray-100 text-ink-gray-600 rounded-xl hover:bg-action-blue-600 hover:text-white transition shadow-sm cursor-pointer"
                            title="Edit"
                          >
                            <Edit2 size={15}/>
                          </button>

                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden flex flex-col gap-4">
              {filteredOffices.map((office) => (
                <div key={office.id} className="bg-surface-white p-5 rounded-3xl shadow-sm border border-line-gray-100 space-y-3">
                  <div className="flex justify-between items-start border-b border-line-gray-100 pb-3">
                    <div>
                      <span className="text-xs print:text-[10px] font-black bg-slate-800 text-white px-2 py-0.5 rounded mr-1.5">
                        #{office.serial_no || "-"}
                      </span>
                      <span className="font-black text-ink-gray-800 uppercase text-base">{office.name}</span>
                      <p className="text-xs print:text-[11px] text-ink-gray-600 font-bold mt-0.5">RL: {office.license_no || "N/A"}</p>
                    </div>
                    <span className="bg-surface-purple-50 text-ink-purple-700 px-2.5 py-1 rounded-full text-xs print:text-[10px] font-black border border-line-purple-200">
                      {office.embassy_day}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-surface-gray-50 p-3 rounded-2xl border border-line-gray-100">
                    <div>
                      <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold">Contact Person</p>
                      <p className="font-bold text-ink-gray-800 mt-0.5">{office.contact_person || "-"}</p>
                    </div>
                    <div>
                      <p className="text-ink-gray-600 text-xs print:text-[9px] uppercase font-bold">Phone Number</p>
                      <p className="font-mono font-bold text-ink-blue-700 mt-0.5">{office.contact_phone || "-"}</p>
                    </div>
                    <div className="col-span-2 pt-1 border-t border-line-gray-200 flex justify-between items-center">
                      <span className="text-xs print:text-[10px] font-bold text-ink-gray-500 uppercase">Processing Fee:</span>
                      <span className="font-black text-ink-gray-900 text-sm">{Number(office.processing_fee || 0).toLocaleString()} ৳</span>
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button
                      disabled={workspace?.readOnly} onClick={() => openEditModal(office)}
                      className="flex-1 bg-surface-gray-100 text-ink-gray-700 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Edit2 size={14}/> Edit
                    </button>

                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Modal Form */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-surface-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <div>
                <h2 className="font-black text-lg uppercase tracking-wider">
                  {isEditMode ? "Edit Office" : "Add Processing Office"}
                </h2>
                <p className="text-xs print:text-[10px] text-ink-gray-400 uppercase font-bold tracking-widest mt-1">
                  Manage Submission Partner
                </p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="hover:text-ink-red-500 transition text-ink-gray-400 cursor-pointer">
                <X size={24}/>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-4 bg-surface-gray-50">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Serial</label>
                  <input
                    type="number"
                    value={formData.serial_no}
                    onChange={(e) => setFormData({ ...formData, serial_no: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Office Name *</label>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value.toUpperCase() })}
                    placeholder="e.g. AL ISLAH INT"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-black uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">License No (RL)</label>
                  <input
                    type="text"
                    value={formData.license_no}
                    onChange={(e) => setFormData({ ...formData, license_no: e.target.value.toUpperCase() })}
                    placeholder="e.g. RL-1628"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Embassy Day *</label>
                  <select
                    value={formData.embassy_day}
                    onChange={(e) => setFormData({ ...formData, embassy_day: e.target.value })}
                    className="w-full px-3 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-black cursor-pointer"
                  >
                    {DAYS_OF_WEEK.map((day) => (
                      <option key={day} value={day}>{day}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Contact Person Name</label>
                  <input
                    type="text"
                    value={formData.contact_person}
                    onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                    placeholder="e.g. Reza Vai"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Contact Phone (WA) *</label>
                  <input
                    type="text"
                    value={formData.contact_phone}
                    onChange={(e) => setFormData({ ...formData, contact_phone: e.target.value })}
                    placeholder="017... or 8801..."
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Processing Fee (BDT)</label>
                  <input
                    type="number"
                    value={formData.processing_fee}
                    onChange={(e) => setFormData({ ...formData, processing_fee: e.target.value })}
                    placeholder="0 ৳"
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs print:text-[10px] font-black text-ink-gray-500 uppercase tracking-widest mb-1 ml-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-line-gray-200 rounded-xl outline-none focus:border-blue-500 bg-surface-white text-sm font-black cursor-pointer"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="pt-3">
                <button
                  type="submit"
                  className="w-full bg-action-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black uppercase tracking-widest text-sm transition shadow-lg active:scale-95 cursor-pointer"
                >
                  {isEditMode ? "Save Changes" : "Save Office to System"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
