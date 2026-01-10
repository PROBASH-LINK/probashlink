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

  // === ৩. সাবমিট হ্যান্ডলার (ডাটাবেস কলাম অনুযায়ী ফিক্সড) ===
  const handleSubmit = async (e: any) => {
    e.preventDefault();
    
    const finalStaffName = (currentUser?.role !== "Admin" && currentUser?.role !== "HR") ? currentUser?.name : formData.staff;
    const finalDue = (parseFloat(formData.amount || "0") - parseFloat(formData.paid || "0")).toString();

    // ডাটাবেস কলামের সাথে ম্যাপিং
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

  // স্ট্যাটাস পরিবর্তন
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
    setFormData({
        ...item,
        passportNo: item.passport_no // Mapping DB to Form
    });
    setUploadedFile(item.passport_scan); setPersonPhoto(item.person_photo);
    setIsEditMode(true); setCurrentEditId(item.id); setIsModalOpen(true);
  };

  const getStatusColorClass = (status: string) => {
    if(status === 'Completed' || status === 'Visa Issued' || status === 'Flight Confirmed') return "text-green-700 bg-green-50 border-green-200";
    if(status === 'Processing' || status === 'Active') return "text-blue-700 bg-blue-100 border-blue-200";
    return "text-gray-700 bg-gray-100 border-gray-200";
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      <div className="mb-6"><h1 className="text-xl font-bold text-gray-800">Passport Management</h1></div>

      <div className="bg-white p-4 rounded-t-lg shadow-sm border flex justify-end gap-2">
        <button onClick={openAddModal} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold">+ Add New</button>
        <div className="relative"><input type="text" value={searchTerm} onChange={handleSearch} placeholder="Search..." className="border rounded-l px-3 py-2 text-sm w-64 outline-none" /><button className="bg-blue-600 text-white px-3 py-2 rounded-r">🔍</button></div>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border border-gray-200 overflow-x-auto pb-20">
        <table className="w-full text-center text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs uppercase">
                <tr>
                    <th className="px-4 py-3 border-r">SL</th>
                    <th className="px-4 py-3 border-r text-blue-600">ID</th>
                    <th className="px-4 py-3 border-r">Passport No</th>
                    <th className="px-4 py-3 border-r">Name</th>
                    <th className="px-4 py-3 border-r">Mobile</th>
                    <th className="px-4 py-3 border-r">Staff</th>
                    <th className="px-4 py-3 border-r">Due</th>
                    <th className="px-4 py-3 border-r">Status</th>
                    <th className="px-4 py-3">Action</th>
                </tr>
            </thead>
            <tbody>
                {filteredPassports.map((item, index) => (
                    <tr key={item.id} className="hover:bg-blue-50 border-b text-xs">
                        <td className="px-4 py-3 border-r">{index + 1}</td>
                        <td className="px-4 py-3 border-r font-bold text-blue-600">{item.unique_id}</td>
                        <td className="px-4 py-3 border-r font-bold">{item.passport_no}</td>
                        <td className="px-4 py-3 border-r uppercase text-left pl-4">{item.name}</td>
                        <td className="px-4 py-3 border-r">{item.mobile}</td>
                        <td className="px-4 py-3 border-r">{item.staff}</td>
                        <td className="px-4 py-3 border-r font-bold text-red-600">{item.due}</td>
                        <td className="px-4 py-3 border-r">
                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                <select value={item.status} onChange={(e) => handleStatusChange(item.id, e.target.value)} className={`border px-2 py-1 rounded text-[10px] font-bold outline-none ${getStatusColorClass(item.status)}`}>
                                    {masterStatus.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                            ) : (
                                <span className={`px-2 py-1 rounded text-[10px] font-bold ${getStatusColorClass(item.status)}`}>{item.status}</span>
                            )}
                        </td>
                        <td className="px-4 py-3 flex justify-center gap-1">
                            <button onClick={() => { setSelectedScan(item.passport_scan); setIsViewModalOpen(true); }} className="p-1 bg-gray-100 rounded">👁️</button>
                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && <button onClick={() => openEditModal(item)} className="p-1 bg-blue-50 text-blue-600 rounded">✏️</button>}
                            {currentUser?.role === "Admin" && <button onClick={() => { if(confirm("Delete?")) supabase.from('passport_list').delete().eq('id', item.id).then(()=>fetchData()) }} className="p-1 bg-red-50 text-red-600 rounded">🗑️</button>}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl overflow-hidden">
                <div className="bg-blue-600 p-4 text-white font-bold flex justify-between"><span>NEW PASSPORT ENTRY</span><button onClick={() => setIsModalOpen(false)}>✕</button></div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto text-sm">
                    <input required name="name" placeholder="Full Name" value={formData.name} onChange={handleInputChange} className="border w-full p-2 rounded"/>
                    <div className="grid grid-cols-2 gap-3">
                        <input required name="passportNo" placeholder="Passport Number" value={formData.passportNo} onChange={handleInputChange} className="border w-full p-2 rounded"/>
                        <input required name="mobile" placeholder="Mobile Number" value={formData.mobile} onChange={handleInputChange} className="border w-full p-2 rounded"/>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <select required name="category" value={formData.category} onChange={handleInputChange} className="border w-full p-2 rounded bg-white">
                            <option value="">Select Category</option>
                            {categoriesList.map((c:any, i) => <option key={i} value={c.trade}>{c.trade}</option>)}
                        </select>
                        {currentUser?.role === "Admin" || currentUser?.role === "HR" ? (
                            <select name="staff" value={formData.staff} onChange={handleInputChange} className="border w-full p-2 rounded bg-white">
                                <option value="">Select Staff</option>
                                {staffList.map((s:any, i) => <option key={i} value={s.name}>{s.name}</option>)}
                            </select>
                        ) : <input type="text" value={currentUser?.name} disabled className="border w-full p-2 rounded bg-gray-100"/>}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <input type="number" name="age" placeholder="Age" value={formData.age} onChange={handleInputChange} className="border w-full p-2 rounded"/>
                        <input type="text" readOnly value={`Rate: ${formData.amount}`} className="border w-full p-2 rounded bg-gray-50 font-bold text-blue-600"/>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <label className="block text-center border-2 border-dashed p-3 rounded cursor-pointer hover:bg-gray-50">
                            <span className="text-[10px] font-bold text-gray-400">Passport Copy</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                        </label>
                        <label className="block text-center border-2 border-dashed p-3 rounded cursor-pointer hover:bg-gray-50">
                            <span className="text-[10px] font-bold text-gray-400">Photo</span>
                            <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'photo')} className="hidden" />
                        </label>
                    </div>
                    <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded font-bold">SAVE TO DATABASE</button>
                </form>
            </div>
        </div>
      )}

      {isViewModalOpen && selectedScan && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80" onClick={() => setIsViewModalOpen(false)}>
            <img src={selectedScan} alt="Document" className="max-w-full max-h-full rounded" />
        </div>
      )}
    </div>
  );
}