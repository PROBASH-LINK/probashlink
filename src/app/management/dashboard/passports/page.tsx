"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

export default function PassportListPage() {
  
  // === স্টেটস ===
  const [passports, setPassports] = useState<any[]>([]);
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", 
    amount: "0", paid: "0", due: "0", date: "", status: "Pending", age: ""
  });

  const masterStatus = ["Pending", "Active", "Processing", "Completed", "Visa Issued", "Flight Confirmed", "Rejected"];

  // === ১. ডাটা লোড করা ===
  const fetchData = async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(sessionUser);

    let query = supabase.from('passport_list').select('*').order('id', { ascending: false });
    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        query = query.eq('staff', sessionUser.name);
    }
    const { data: pData } = await query;
    setPassports(pData || []);
    setFilteredPassports(pData || []);

    const { data: cData } = await supabase.from('work_categories').select('*');
    setCategoriesList(cData || []);

    const { data: sData } = await supabase.from('staff_list').select('name');
    setStaffList(sData || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  // === ২. ইনপুট হ্যান্ডলার ===
  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    let updatedFormData = { ...formData, [name]: value };

    if (name === "category") {
        const selectedCat = categoriesList.find(c => c.trade === value);
        if (selectedCat) {
            updatedFormData.amount = selectedCat.rate;
            updatedFormData.due = (parseFloat(selectedCat.rate) - parseFloat(formData.paid)).toString();
        }
    }
    setFormData(updatedFormData);
  };

  const handleFileChange = (e: any, type: 'passport' | 'photo') => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (type === 'passport') setUploadedFile(reader.result as string);
        else setPersonPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  // === ৩. সাবমিট হ্যান্ডলার ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    
    // নিরাপত্তা চেক: শুধুমাত্র এডমিন বা এইচআর সাবমিট করতে পারবে
    if (currentUser?.role !== "Admin" && currentUser?.role !== "HR") {
        alert("Permission Denied: Only HR and Admin can create entries.");
        return;
    }

    const finalStaffName = (currentUser?.role !== "Admin" && currentUser?.role !== "HR") ? currentUser?.name : formData.staff;
    const finalDue = (parseFloat(formData.amount || "0") - parseFloat(formData.paid || "0")).toString();

    const dbData = {
        name: formData.name,
        passport_no: formData.passportNo,
        mobile: formData.mobile,
        category: formData.category,
        staff: finalStaffName,
        age: formData.age,
        date: formData.date || new Date().toISOString().split('T')[0],
        amount: parseFloat(formData.amount),
        paid: parseFloat(formData.paid),
        due: parseFloat(finalDue),
        status: formData.status,
        passport_scan: uploadedFile,
        person_photo: personPhoto
    };

    if (isEditMode && currentEditId) {
      const { error } = await supabase.from('passport_list').update(dbData).eq('id', currentEditId);
      if (error) alert("Update Error: " + error.message);
      else alert("Updated Successfully!");
    } else {
      const newId = Math.floor(1000 + Math.random() * 9000).toString();
      const { error } = await supabase.from('passport_list').insert([{ ...dbData, unique_id: newId }]);
      if (error) alert("Insert Error: " + error.message);
      else alert("New Passport Added Successfully!");
    }

    fetchData();
    setIsModalOpen(false);
  };

  const handleStatusChange = async (id: number, newStatus: string) => {
    await supabase.from('passport_list').update({ status: newStatus }).eq('id', id);
    fetchData();
  };

  const handleSearch = (e: any) => {
    const term = e.target.value.toLowerCase();
    setSearchTerm(term);
    const filtered = passports.filter(item => 
      item.unique_id?.toString().includes(term) || 
      item.name.toLowerCase().includes(term) || 
      item.passport_no.toLowerCase().includes(term) || 
      item.mobile?.includes(term)
    );
    setFilteredPassports(filtered);
  };

  const openAddModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const defaultStaff = currentUser?.role !== "Admin" && currentUser?.role !== "HR" ? currentUser?.name : "";
    setFormData({ name: "", passportNo: "", mobile: "", category: "", staff: defaultStaff, age: "", amount: "0", paid: "0", due: "0", date: today, status: "Pending" });
    setUploadedFile(null); setPersonPhoto(null); setIsEditMode(false); setIsModalOpen(true);
  };

  const openEditModal = (item: any) => {
    setFormData({ ...item, passportNo: item.passport_no });
    setUploadedFile(item.passport_scan); setPersonPhoto(item.person_photo);
    setIsEditMode(true); setCurrentEditId(item.id); setIsModalOpen(true);
  };

  const getStatusColorClass = (status: string) => {
    if(status === 'Completed' || status === 'Visa Issued' || status === 'Flight Confirmed') return "text-green-700 bg-green-100 border border-green-200";
    if(status === 'Processing' || status === 'Active') return "text-blue-700 bg-blue-100 border border-blue-200";
    if(status === 'Rejected') return "text-red-700 bg-red-100 border border-red-200";
    return "text-yellow-700 bg-yellow-100 border border-yellow-200";
  };

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20">
      
      {/* Header Section */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 mb-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <div>
                <p className="text-gray-400 text-xs font-bold uppercase tracking-widest mb-1">Dashboard / Passport</p>
                <h1 className="text-2xl font-bold text-gray-800">Passport Management</h1>
            </div>
            <div className="flex w-full md:w-auto gap-2">
                <div className="relative w-full md:w-64">
                    <span className="absolute left-3 top-2.5 text-gray-400">🔍</span>
                    <input 
                        type="text" 
                        value={searchTerm} 
                        onChange={handleSearch} 
                        placeholder="Search ID, Name..." 
                        className="w-full border bg-gray-50 pl-10 pr-4 py-2 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 transition" 
                    />
                </div>
                
                {/* শুধুমাত্র Admin এবং HR এর জন্য Add Button দৃশ্যমান */}
                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <button onClick={openAddModal} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-lg transition flex items-center gap-2 whitespace-nowrap">
                       <span>+</span> <span className="hidden sm:inline">Add New</span>
                    </button>
                )}
            </div>
        </div>
      </div>

      {/* Loading State */}
      {loading && <div className="text-center py-10 text-gray-500 animate-pulse">Loading Data...</div>}

      {/* Content Container */}
      <div className="px-4 max-w-7xl mx-auto w-full">
        
        {/* === Desktop Table View (Hidden on Mobile) === */}
        <div className="hidden md:block bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                        <tr>
                            <th className="px-6 py-4">SL</th>
                            <th className="px-6 py-4">ID</th>
                            <th className="px-6 py-4">Passport & Name</th>
                            <th className="px-6 py-4">Mobile & Staff</th>
                            <th className="px-6 py-4 text-center">Due</th>
                            <th className="px-6 py-4 text-center">Status</th>
                            <th className="px-6 py-4 text-center">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filteredPassports.map((item, index) => (
                            <tr key={item.id} className="hover:bg-blue-50 transition">
                                <td className="px-6 py-4 text-gray-400">{index + 1}</td>
                                <td className="px-6 py-4 font-mono font-bold text-blue-600">#{item.unique_id}</td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="font-bold text-gray-800 uppercase">{item.name}</span>
                                        <span className="text-xs font-mono text-gray-500">{item.passport_no}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex flex-col">
                                        <span className="text-gray-800">{item.mobile}</span>
                                        <span className="text-xs text-gray-500">Staff: {item.staff}</span>
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-center font-bold text-red-500">{item.due} ৳</td>
                                <td className="px-6 py-4 text-center">
                                    {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                        <select value={item.status} onChange={(e) => handleStatusChange(item.id, e.target.value)} className={`cursor-pointer px-3 py-1 rounded-full text-[10px] font-bold outline-none appearance-none text-center ${getStatusColorClass(item.status)}`}>
                                            {masterStatus.map((s) => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    ) : (
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${getStatusColorClass(item.status)}`}>{item.status}</span>
                                    )}
                                </td>
                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center gap-2">
                                        <button onClick={() => { setSelectedScan(item.passport_scan); setIsViewModalOpen(true); }} className="p-2 bg-gray-100 hover:bg-gray-200 rounded text-gray-600 transition" title="View Scan">👁️</button>
                                        {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                            <button onClick={() => openEditModal(item)} className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded transition" title="Edit">✏️</button>
                                        )}
                                        {currentUser?.role === "Admin" && (
                                            <button onClick={() => { if(confirm("Delete?")) supabase.from('passport_list').delete().eq('id', item.id).then(()=>fetchData()) }} className="p-2 bg-red-50 hover:bg-red-100 text-red-600 rounded transition" title="Delete">🗑️</button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>

        {/* === Mobile Card View (Visible on Mobile) === */}
        <div className="md:hidden flex flex-col gap-4">
            {filteredPassports.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                    <div className="flex justify-between items-start mb-3">
                        <div>
                            <span className="bg-blue-50 text-blue-600 text-[10px] font-bold px-2 py-0.5 rounded mb-1 inline-block">ID: {item.unique_id}</span>
                            <h3 className="font-bold text-gray-800 text-lg uppercase">{item.name}</h3>
                            <p className="text-xs text-gray-500 font-mono">{item.passport_no}</p>
                        </div>
                        <div className="text-right">
                             {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                <select value={item.status} onChange={(e) => handleStatusChange(item.id, e.target.value)} className={`block w-full text-right bg-transparent text-[10px] font-bold outline-none ${getStatusColorClass(item.status).split(' ')[0]}`}>
                                    {masterStatus.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                            ) : (
                                <span className={`px-2 py-1 rounded text-[10px] font-bold ${getStatusColorClass(item.status)}`}>{item.status}</span>
                            )}
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3 mb-4 text-xs text-gray-600">
                        <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase">Mobile</p>
                            <p className="font-bold">{item.mobile}</p>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg">
                            <p className="text-[10px] text-gray-400 uppercase">Due Amount</p>
                            <p className="font-bold text-red-500">{item.due} ৳</p>
                        </div>
                        <div className="bg-gray-50 p-2 rounded-lg col-span-2 flex justify-between">
                            <div>
                                <p className="text-[10px] text-gray-400 uppercase">Reference</p>
                                <p className="font-bold">{item.staff}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] text-gray-400 uppercase">Category</p>
                                <p className="font-bold">{item.category}</p>
                            </div>
                        </div>
                    </div>

                    <div className="flex gap-2 border-t pt-3">
                        <button onClick={() => { setSelectedScan(item.passport_scan); setIsViewModalOpen(true); }} className="flex-1 py-2 bg-gray-100 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-200">Scan 👁️</button>
                        {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                            <button onClick={() => openEditModal(item)} className="flex-1 py-2 bg-blue-50 rounded-lg text-xs font-bold text-blue-600 hover:bg-blue-100">Edit ✏️</button>
                        )}
                        {currentUser?.role === "Admin" && (
                            <button onClick={() => { if(confirm("Delete?")) supabase.from('passport_list').delete().eq('id', item.id).then(()=>fetchData()) }} className="flex-1 py-2 bg-red-50 rounded-lg text-xs font-bold text-red-600 hover:bg-red-100">Delete 🗑️</button>
                        )}
                    </div>
                </div>
            ))}
            {filteredPassports.length === 0 && <div className="text-center text-gray-400 py-10">No data found</div>}
        </div>
      </div>

      {/* === Modal === */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden my-auto">
                <div className="bg-[#0f172a] p-5 text-white font-bold flex justify-between items-center">
                    <span className="uppercase tracking-wide">{isEditMode ? "Update Details" : "New Entry"}</span>
                    <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-white transition text-xl">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4 bg-gray-50 max-h-[85vh] overflow-y-auto">
                    
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-gray-500 uppercase">Full Name</label>
                        <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full border p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"/>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase">Passport No</label>
                            <input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="w-full border p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"/>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase">Mobile</label>
                            <input required name="mobile" value={formData.mobile} onChange={handleInputChange} className="w-full border p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"/>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                             <label className="text-xs font-bold text-gray-500 uppercase">Job Category</label>
                             <select required name="category" value={formData.category} onChange={handleInputChange} className="w-full border p-3 rounded-lg bg-white outline-none">
                                <option value="">Select Category</option>
                                {categoriesList.map((c:any, i) => <option key={i} value={c.trade}>{c.trade}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase">Staff Ref</label>
                            {currentUser?.role === "Admin" || currentUser?.role === "HR" ? (
                                <select name="staff" value={formData.staff} onChange={handleInputChange} className="w-full border p-3 rounded-lg bg-white outline-none">
                                    <option value="">Select Staff</option>
                                    {staffList.map((s:any, i) => <option key={i} value={s.name}>{s.name}</option>)}
                                </select>
                            ) : <input type="text" value={currentUser?.name} disabled className="w-full border p-3 rounded-lg bg-gray-100 text-gray-500"/>}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                         <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase">Age</label>
                            <input type="number" name="age" value={formData.age} onChange={handleInputChange} className="w-full border p-3 rounded-lg bg-white outline-none"/>
                        </div>
                         <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase">Total Rate</label>
                            <input type="text" readOnly value={formData.amount} className="w-full border p-3 rounded-lg bg-blue-50 font-bold text-blue-800 text-center"/>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 pt-2">
                        <label className={`block text-center border-2 border-dashed p-4 rounded-xl cursor-pointer hover:bg-blue-50 transition ${uploadedFile ? 'border-green-500 bg-green-50' : 'border-gray-300'}`}>
                            <span className="text-xl block mb-1">{uploadedFile ? '✅' : '📄'}</span>
                            <span className="text-[10px] font-bold text-gray-500 uppercase">Passport Scan</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                        </label>
                        <label className={`block text-center border-2 border-dashed p-4 rounded-xl cursor-pointer hover:bg-blue-50 transition ${personPhoto ? 'border-green-500 bg-green-50' : 'border-gray-300'}`}>
                            <span className="text-xl block mb-1">{personPhoto ? '✅' : '👤'}</span>
                            <span className="text-[10px] font-bold text-gray-500 uppercase">User Photo</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'photo')} className="hidden" />
                        </label>
                    </div>

                    <button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold shadow-lg transition text-sm tracking-wide">
                        {isEditMode ? "UPDATE DATA" : "SAVE ENTRY"}
                    </button>
                </form>
            </div>
        </div>
      )}

      {/* Image Viewer Modal */}
      {isViewModalOpen && selectedScan && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative max-w-4xl max-h-full">
                <button className="absolute -top-10 right-0 text-white text-3xl font-bold hover:text-red-500">✕</button>
                <img src={selectedScan} alt="Document" className="max-w-full max-h-[85vh] rounded-lg shadow-2xl border-4 border-white" />
            </div>
        </div>
      )}
    </div>
  );
}