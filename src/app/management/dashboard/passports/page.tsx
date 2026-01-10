"use client";

import { useState, useEffect } from "react";
import Image from "next/image";

export default function PassportListPage() {
  
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [passports, setPassports] = useState<any[]>([]);
  const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const [staffList, setStaffList] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", age: "",
    date: "", amount: "", paid: "0", due: "", status: "Pending"
  });

  const masterStatus = ["Pending", "Active", "Processing", "Completed", "Visa Issued", "Flight Confirmed", "Rejected"];

  useEffect(() => {
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    setCurrentUser(sessionUser);

    const storedPassports = localStorage.getItem("passportList");
    let parsedData = storedPassports ? JSON.parse(storedPassports) : [];

    if (sessionUser && sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        parsedData = parsedData.filter((p: any) => p.staff === sessionUser.name);
    }
    
    setPassports(parsedData);
    setFilteredPassports(parsedData);

    const storedCategories = localStorage.getItem("workCategories");
    if (storedCategories) setCategoriesList(JSON.parse(storedCategories));
    
    const storedStaff = localStorage.getItem("staffList");
    if (storedStaff) setStaffList(JSON.parse(storedStaff));
  }, []);

  const handleSearch = (e: any) => {
    const term = e.target.value.toLowerCase();
    setSearchTerm(term);
    const filtered = passports.filter(item => 
      item.uniqueId?.toString().includes(term) || item.name.toLowerCase().includes(term) || 
      item.passportNo.toLowerCase().includes(term) || item.mobile?.includes(term)
    );
    setFilteredPassports(filtered);
  };

  const handleInputChange = (e: any) => {
    const { name, value } = e.target;
    let updatedFormData = { ...formData, [name]: value };
    if (name === "category") {
        const selectedCat = categoriesList.find(c => c.trade === value);
        if (selectedCat) {
            updatedFormData.amount = selectedCat.rate;
            updatedFormData.due = (parseFloat(selectedCat.rate) - parseFloat(updatedFormData.paid || "0")).toString();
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

  const handleStatusChange = (id: number, newStatus: string) => {
    const allPassports = JSON.parse(localStorage.getItem("passportList") || "[]");
    const updatedMaster = allPassports.map((item: any) => item.id === id ? { ...item, status: newStatus } : item);
    localStorage.setItem("passportList", JSON.stringify(updatedMaster));
    if (currentUser?.role === 'Admin' || currentUser?.role === 'HR') {
        setFilteredPassports(updatedMaster);
    } else {
        setFilteredPassports(updatedMaster.filter((p: any) => p.staff === currentUser?.name));
    }
  };

  const openAddModal = () => {
    const today = new Date().toISOString().split('T')[0];
    const defaultStaff = currentUser?.role !== "Admin" && currentUser?.role !== "HR" ? currentUser?.name : "";
    setFormData({ 
      name: "", passportNo: "", mobile: "", category: "", staff: defaultStaff, 
      age: "", date: today, amount: "", paid: "0", due: "", status: "Pending" 
    });
    setUploadedFile(null); setPersonPhoto(null);
    setIsEditMode(false); setIsModalOpen(true);
  };
  
  const openEditModal = (item: any) => {
    setFormData(item);
    setUploadedFile(item.passportScan || null); setPersonPhoto(item.personPhoto || null);
    setIsEditMode(true); setCurrentEditId(item.id); setIsModalOpen(true);
  };

  const openViewModal = (scan: string) => { if (scan) { setSelectedScan(scan); setIsViewModalOpen(true); } else { alert("No scan available."); } };

  const handleSubmit = (e: any) => {
    e.preventDefault();
    const finalStaffName = (currentUser?.role !== "Admin" && currentUser?.role !== "HR") ? currentUser?.name : formData.staff;
    const finalData = { ...formData, staff: finalStaffName, due: (parseFloat(formData.amount || "0") - parseFloat(formData.paid || "0")).toString() };
    
    let allPassports = JSON.parse(localStorage.getItem("passportList") || "[]");
    let updatedPassports;

    if (isEditMode) {
      updatedPassports = allPassports.map((item: any) => item.id === currentEditId ? { ...item, ...finalData, passportScan: uploadedFile, personPhoto: personPhoto } : item);
    } else {
      const newPassport = { id: Date.now(), uniqueId: Math.floor(1000 + Math.random() * 9000).toString(), passportScan: uploadedFile, personPhoto: personPhoto, ...finalData };
      updatedPassports = [newPassport, ...allPassports];
    }
    
    localStorage.setItem("passportList", JSON.stringify(updatedPassports));
    
    if (currentUser?.role !== "Admin" && currentUser?.role !== "HR") {
        setFilteredPassports(updatedPassports.filter((p:any) => p.staff === currentUser?.name));
    } else {
        setFilteredPassports(updatedPassports);
    }
    setIsModalOpen(false);
  };

  const handleDelete = (id: number) => {
    if(confirm("Delete?")) {
      const allPassports = JSON.parse(localStorage.getItem("passportList") || "[]");
      const updated = allPassports.filter((item: any) => item.id !== id);
      localStorage.setItem("passportList", JSON.stringify(updated));
      if(currentUser?.role !== "Admin" && currentUser?.role !== "HR") {
          setFilteredPassports(updated.filter((p:any) => p.staff === currentUser?.name));
      } else {
          setFilteredPassports(updated);
      }
    }
  };

  const getStatusColorClass = (status: string) => {
     if(status === 'Completed' || status === 'Visa Issued' || status === 'Flight Confirmed') return "text-green-700 bg-green-100 border-green-200";
     if(status === 'Processing' || status === 'Active') return "text-blue-700 bg-blue-100 border-blue-200";
     if(status === 'Rejected') return "text-red-700 bg-red-100 border-red-200";
     return "text-gray-700 bg-gray-100 border-gray-200";
  };

  return (
    <div className="w-full flex flex-col min-h-screen">
      
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-800">Passport Management</h1>
      </div>

      <div className="bg-white p-4 rounded-t-lg shadow-sm border flex justify-end gap-2">
        <button onClick={openAddModal} className="bg-blue-600 text-white px-4 py-2 rounded text-sm font-bold">+ Add New</button>
        <div className="relative"><input type="text" value={searchTerm} onChange={handleSearch} placeholder="Search..." className="border rounded-l px-3 py-2 text-sm w-64" /><button className="bg-blue-600 text-white px-3 py-2 rounded-r">🔍</button></div>
      </div>

      <div className="bg-white rounded-b-lg shadow-sm border overflow-x-auto pb-20">
        <table className="w-full text-left text-sm text-gray-600 whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-800 font-bold border-b text-xs">
                <tr>
                    <th className="px-4 py-3 border-r w-10 text-center">SL</th>
                    <th className="px-4 py-3 border-r text-center">ID</th>
                    <th className="px-4 py-3 border-r">Passport No</th>
                    <th className="px-4 py-3 border-r">Name</th>
                    <th className="px-4 py-3 border-r">Mobile</th>
                    <th className="px-4 py-3 border-r">Category</th>
                    <th className="px-4 py-3 border-r">Staff</th>
                    <th className="px-4 py-3 border-r text-center">Date</th>
                    <th className="px-4 py-3 border-r text-right">Total</th>
                    <th className="px-4 py-3 border-r text-right text-green-600">Paid</th>
                    <th className="px-4 py-3 border-r text-right text-red-600">Due</th>
                    <th className="px-4 py-3 border-r text-center">Status</th>
                    <th className="px-4 py-3 text-center">Action</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
                {filteredPassports.map((item, index) => (
                    <tr key={item.id} className="hover:bg-blue-50 text-xs">
                        <td className="px-4 py-3 border-r text-center">{index + 1}</td>
                        <td className="px-4 py-3 border-r text-center font-mono font-bold text-blue-600">{item.uniqueId}</td>
                        <td className="px-4 py-3 border-r font-mono text-gray-700">{item.passportNo}</td>
                        <td className="px-4 py-3 border-r uppercase">{item.name}</td>
                        <td className="px-4 py-3 border-r">{item.mobile}</td>
                        <td className="px-4 py-3 border-r">{item.category}</td>
                        <td className="px-4 py-3 border-r">{item.staff}</td>
                        <td className="px-4 py-3 border-r text-center">{item.date}</td>
                        <td className="px-4 py-3 border-r text-right font-mono font-bold">{item.amount || 0}</td>
                        <td className="px-4 py-3 border-r text-right font-mono font-bold text-green-600">{item.paid || 0}</td>
                        <td className="px-4 py-3 border-r text-right font-mono font-bold text-red-600">{item.due || 0}</td>
                        
                        <td className="px-4 py-3 border-r text-center">
                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') ? (
                                <select value={item.status} onChange={(e) => handleStatusChange(item.id, e.target.value)} className={`border px-2 py-1 rounded text-[10px] font-bold cursor-pointer outline-none ${getStatusColorClass(item.status)}`}>
                                    {masterStatus.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                            ) : (
                                <span className={`px-2 py-1 rounded text-[10px] font-bold ${getStatusColorClass(item.status)}`}>{item.status}</span>
                            )}
                        </td>

                        <td className="px-4 py-3 text-center flex justify-center gap-1">
                            <button onClick={() => openViewModal(item.passportScan)}>👁️</button>
                            {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                <button onClick={() => openEditModal(item)}>✏️</button>
                            )}
                            {currentUser?.role === 'Admin' && (
                                <button onClick={() => handleDelete(item.id)}>🗑️</button>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
      </div>

       {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white w-full max-w-lg rounded-xl shadow-2xl relative overflow-hidden">
                <div className="bg-blue-600 p-4 flex justify-between text-white"><h2 className="font-bold">{isEditMode ? "Update" : "Add"}</h2><button onClick={() => setIsModalOpen(false)}>✕</button></div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                    {/* ... Form Inputs Same as Before ... */}
                     <div className="grid grid-cols-2 gap-3">
                         <div>
                            <label className="text-xs font-bold mb-1">Name *</label>
                            <input required name="name" value={formData.name} onChange={handleInputChange} className="border w-full p-2 rounded text-sm"/>
                         </div>
                         <div>
                             <label className="text-xs font-bold mb-1">Staff</label>
                             {currentUser?.role === "Admin" || currentUser?.role === "HR" ? (
                                <select name="staff" value={formData.staff} onChange={handleInputChange} className="border w-full p-2 rounded text-sm bg-white">
                                    <option value="">Select</option>
                                    {staffList.map((s:any, i:number) => <option key={i} value={s.name}>{s.name}</option>)}
                                </select>
                             ) : (
                                <input type="text" value={currentUser?.name} disabled className="border w-full p-2 rounded text-sm bg-gray-100"/>
                             )}
                         </div>
                    </div>
                    {/* ... Other inputs ... */}
                    <div className="grid grid-cols-2 gap-3">
                        <div><label className="text-xs font-bold mb-1">Passport No *</label><input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="border w-full p-2 rounded text-sm"/></div>
                        <div><label className="text-xs font-bold mb-1">Mobile *</label><input required name="mobile" value={formData.mobile} onChange={handleInputChange} className="border w-full p-2 rounded text-sm"/></div>
                    </div>
                    <div>
                         <label className="text-xs font-bold mb-1">Category *</label>
                         <select required name="category" value={formData.category} onChange={handleInputChange} className="border w-full p-2 rounded text-sm bg-white">
                             <option value="">Select</option>
                             {categoriesList.map((c:any, i:number) => <option key={i} value={c.trade}>{c.trade}</option>)}
                         </select>
                    </div>
                    
                    <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded font-bold">Save</button>
                 </form>
            </div>
        </div>
       )}

      {isViewModalOpen && selectedScan && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80" onClick={() => setIsViewModalOpen(false)}>
            <img src={selectedScan} alt="Scan" className="max-w-full max-h-full rounded" />
        </div>
      )}

    </div>
  );
}