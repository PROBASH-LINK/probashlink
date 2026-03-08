"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";

const ITEMS_PER_PAGE = 10;

export default function PassportListPage() {
  const router = useRouter();

  const [passports, setPassports] = useState<any[]>([]);
  const[searchTerm, setSearchTerm] = useState("");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [categoriesList, setCategoriesList] = useState<any[]>([]);
  const[staffList, setStaffList] = useState<any[]>([]);
  
  const[allPassportsForRef, setAllPassportsForRef] = useState<any[]>([]);

  const [page, setPage] = useState(0); 
  const [totalCount, setTotalCount] = useState(0);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const[isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedScan, setSelectedScan] = useState<string | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);
  const[isEditMode, setIsEditMode] = useState(false);
  const [currentEditId, setCurrentEditId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  
  const[uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [personPhoto, setPersonPhoto] = useState<string | null>(null);

  // === NEW: Stats State ===
  const[stats, setStats] = useState({ total: 0, currentMonth: 0, previousMonth: 0 });

  const[formData, setFormData] = useState({
    name: "", passportNo: "", mobile: "", category: "", staff: "", 
    amount: "0", date: "", status: "Active", age: "", 
    referred_by: "", is_free_medical: false 
  });

  // === NEW: Fetch Stats Function ===
  const fetchStats = async (user: any) => {
    let query = supabase.from('passport_list').select('date');
    if (user.role !== "Admin" && user.role !== "HR") {
        query = query.eq('staff', user.name);
    }
    const { data } = await query;
    if (data) {
        const now = new Date();
        const currentMonth = now.getMonth();
        const currentYear = now.getFullYear();

        let prevMonth = currentMonth - 1;
        let prevYear = currentYear;
        if (prevMonth < 0) {
            prevMonth = 11;
            prevYear--;
        }

        let currMonthCount = 0;
        let prevMonthCount = 0;

        data.forEach((item: any) => {
            if (item.date) {
                const d = new Date(item.date);
                if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) currMonthCount++;
                if (d.getMonth() === prevMonth && d.getFullYear() === prevYear) prevMonthCount++;
            }
        });

        setStats({ total: data.length, currentMonth: currMonthCount, previousMonth: prevMonthCount });
    }
  };

  useEffect(() => {
    const loadMetadata = async () => {
        const session = localStorage.getItem("currentUser");
        if (!session) {
          router.replace("/management/login");
          return;
        }
        const user = JSON.parse(session);
        setCurrentUser(user);
        
        fetchStats(user); // Load stats initially

        const [catRes, staffRes, allPassRes] = await Promise.all([
            supabase.from('work_categories').select('*'),
            supabase.from('staff_list').select('name'),
            supabase.from('passport_list').select('id, name, passport_no, staff').order('id', { ascending: false }) 
        ]);
        setCategoriesList(catRes.data ||[]);
        setStaffList(staffRes.data || []);
        setAllPassportsForRef(allPassRes.data ||[]);
    };
    loadMetadata();
  }, [router]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const sessionUser = JSON.parse(localStorage.getItem("currentUser") || "{}");
    const from = page * ITEMS_PER_PAGE;
    const to = from + ITEMS_PER_PAGE - 1;

    let query = supabase
      .from('passport_list')
      .select('id, unique_id, name, passport_no, mobile, category, staff, due, status, amount, paid, date, age, referred_by, is_free_medical', { count: 'estimated' });

    if (searchTerm) {
        query = query.or(`unique_id.ilike.%${searchTerm}%,name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%,mobile.ilike.%${searchTerm}%`);
    }

    if (sessionUser.role !== "Admin" && sessionUser.role !== "HR") {
        query = query.eq('staff', sessionUser.name);
    }

    const { data: pData, count, error } = await query
        .order('id', { ascending: false })
        .range(from, to);
    
    if (error) console.error("Fetch error:", error);
    
    setPassports(pData ||[]);
    setTotalCount(count || 0);
    setLoading(false);
  },[page, searchTerm]);

  useEffect(() => {
    const timer = setTimeout(() => fetchData(), 400);
    return () => clearTimeout(timer);
  },[fetchData]);

  const handleViewScan = async (id: number) => {
    setLoadingScan(true);
    setIsViewModalOpen(true);
    setSelectedScan(null);
    const { data } = await supabase.from('passport_list').select('passport_scan').eq('id', id).single();
    if (data?.passport_scan) setSelectedScan(data.passport_scan);
    setLoadingScan(false);
  };

  const handleOpenEdit = async (item: any) => {
    setLoading(true);
    const { data } = await supabase.from('passport_list').select('*').eq('id', item.id).single();
    if (data) {
        setFormData({ 
          ...data, 
          passportNo: data.passport_no,
          referred_by: data.referred_by || "", 
          is_free_medical: data.is_free_medical || false 
        });
        setUploadedFile(data.passport_scan); 
        setPersonPhoto(data.person_photo);
        setIsEditMode(true); 
        setCurrentEditId(data.id); 
        setIsModalOpen(true);
    }
    setLoading(false);
  };

  const handleInputChange = (e: any) => {
    const { name, value, type, checked } = e.target;
    let updatedFormData = { ...formData, [name]: type === 'checkbox' ? checked : value };
    
    if (name === "category") {
        const selectedCat = categoriesList.find(c => c.trade === value);
        if (selectedCat) updatedFormData.amount = selectedCat.rate;
        
        const isFreeVisa = value.toLowerCase().includes("free visa") || value.includes("ফ্রি ভিসা");
        if (isFreeVisa) {
            updatedFormData.referred_by = "";
            updatedFormData.is_free_medical = false;
        }
    }

    if (name === "staff") {
        updatedFormData.referred_by = "";
        updatedFormData.is_free_medical = false;
    }

    if (name === "referred_by") {
        updatedFormData.is_free_medical = value !== "";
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

  const handleSubmit = async (e: any) => {
    e.preventDefault();
    setLoading(true);
    const finalStaff = (currentUser?.role === "Admin" || currentUser?.role === "HR") ? formData.staff : currentUser?.name;
    const dbData = {
        name: formData.name, passport_no: formData.passportNo, mobile: formData.mobile,
        category: formData.category, staff: finalStaff, age: formData.age,
        date: formData.date || new Date().toISOString().split('T')[0],
        amount: parseFloat(formData.amount), 
        due: parseFloat(formData.amount),
        status: "Active", passport_scan: uploadedFile, person_photo: personPhoto,
        referred_by: formData.referred_by ? parseInt(formData.referred_by) : null,
        is_free_medical: formData.is_free_medical 
    };

    let passportId = null;

    if (isEditMode && currentEditId) {
      await supabase.from('passport_list').update(dbData).eq('id', currentEditId);
      passportId = currentEditId;
      await logActivity('UPDATE', 'Passport List', `Updated passport details of ${dbData.name} (Passport No: ${dbData.passport_no})`);
    } else {
      const { data: lastEntry } = await supabase.from('passport_list').select('unique_id').order('unique_id', { ascending: false }).limit(1).single();
      const nextId = lastEntry ? parseInt(lastEntry.unique_id) + 1 : 1001;
      
      const { data: newPassport, error } = await supabase.from('passport_list').insert([{ ...dbData, unique_id: nextId.toString() }]).select().single();
      
      if(newPassport) {
          passportId = newPassport.id;
          
          if(dbData.staff) {
              const isFreeVisa = dbData.category.toLowerCase().includes("free visa") || dbData.category.includes("ফ্রি ভিসা");
              const commAmount = isFreeVisa ? 10000 : 30000;
              
              await supabase.from('staff_commissions').insert([{
                  passport_id: newPassport.id,
                  staff_name: dbData.staff,
                  amount: commAmount,
                  status: 'LOCKED'
              }]);
          }
      }
      await logActivity('ADD', 'Passport List', `Added new passport for ${dbData.name} (Passport No: ${dbData.passport_no})`);
    }
    setIsModalOpen(false);
    fetchData();
    fetchStats(currentUser); // Update stats after new entry
  };

  const availableReferrals = allPassportsForRef.filter(p => p.staff === formData.staff);
  const isFreeVisaSelected = formData.category && (formData.category.toLowerCase().includes("free visa") || formData.category.includes("ফ্রি ভিসা"));

  return (
    <div className="w-full flex flex-col min-h-screen bg-gray-50 pb-20">
      
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10 px-4 py-4 mb-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4 max-w-7xl mx-auto">
            <div>
                <p className="text-gray-400 text-[10px] font-bold uppercase tracking-widest">Management</p>
                <h1 className="text-xl font-extrabold text-gray-800">Passport Database</h1>
            </div>
            <div className="flex w-full md:w-auto gap-2">
                <input type="text" value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value); setPage(0);}} placeholder="Search ID, Name..." className="flex-1 md:w-64 border bg-gray-50 px-4 py-2 rounded-xl text-sm outline-none focus:ring-2 focus:ring-blue-500 shadow-sm" />
                {(currentUser?.role === "Admin" || currentUser?.role === "HR") && (
                    <button onClick={() => {setIsEditMode(false); setUploadedFile(null); setPersonPhoto(null); setFormData({name:"", passportNo:"", mobile:"", category:"", staff:"", amount:"0", date: new Date().toISOString().split('T')[0], status:"Active", age:"", referred_by:"", is_free_medical: false}); setIsModalOpen(true);}} className="bg-blue-600 text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg">+ New</button>
                )}
            </div>
        </div>
      </div>

      <div className="px-4 max-w-7xl mx-auto w-full">
        
        {/* === NEW: Stats Summary Cards === */}
        <div className="grid grid-cols-3 gap-3 md:gap-6 mb-6">
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-blue-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-blue-600 text-6xl md:text-7xl pointer-events-none">📊</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">Total Passports</p>
                <h3 className="text-xl md:text-3xl font-black text-blue-600 mt-1">{stats.total}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-green-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-green-600 text-6xl md:text-7xl pointer-events-none">📅</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">This Month</p>
                <h3 className="text-xl md:text-3xl font-black text-green-600 mt-1">{stats.currentMonth}</h3>
            </div>
            <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-purple-100 relative overflow-hidden transition hover:shadow-md">
                <div className="absolute right-[-10px] top-[-10px] p-4 opacity-[0.03] text-purple-600 text-6xl md:text-7xl pointer-events-none">⏳</div>
                <p className="text-[9px] md:text-[10px] font-black text-gray-400 uppercase tracking-widest">Last Month</p>
                <h3 className="text-xl md:text-3xl font-black text-purple-600 mt-1">{stats.previousMonth}</h3>
            </div>
        </div>
        {/* === END NEW === */}

        {/* Desktop View */}
        <div className="hidden md:block bg-white rounded-2xl shadow-sm border overflow-hidden">
            <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-gray-50 text-gray-400 font-bold border-b text-[10px] uppercase">
                    <tr>
                        <th className="px-6 py-4">SL</th>
                        <th className="px-6 py-4">ID & Category</th>
                        <th className="px-6 py-4">Name & Passport</th>
                        <th className="px-6 py-4">Date & Staff</th>
                        <th className="px-6 py-4 text-center">Due</th>
                        <th className="px-6 py-4 text-center">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {passports.map((item, index) => (
                        <tr key={item.id} className="hover:bg-blue-50/50 transition">
                            <td className="px-6 py-4 text-gray-300 font-mono">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                            <td className="px-6 py-4">
                                <div className="flex flex-col">
                                    <span className="font-bold text-blue-600 font-mono">#{item.unique_id}</span>
                                    <span className="text-[10px] text-gray-400 font-bold uppercase">{item.category}</span>
                                </div>
                            </td>
                            <td className="px-6 py-4">
                                <div className="flex flex-col">
                                    <span className="font-extrabold text-gray-800 uppercase flex items-center gap-2">
                                        {item.name}
                                        {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200" title="Referred Client">🎁 Free GAMCA</span>}
                                    </span>
                                    <span className="text-xs text-gray-400 font-mono">🛂 {item.passport_no}</span>
                                </div>
                            </td>
                            <td className="px-6 py-4">
                                <div className="flex flex-col">
                                    <span className="font-semibold text-gray-700">{item.date}</span>
                                    <span className="text-[10px] text-gray-400">Ref: {item.staff}</span>
                                </div>
                            </td>
                            <td className="px-6 py-4 text-center font-black text-red-500">{item.due} ৳</td>
                            <td className="px-6 py-4 text-center">
                                <div className="flex justify-center gap-2">
                                    <button onClick={() => handleViewScan(item.id)} className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full hover:bg-gray-200 transition">👁️</button>
                                    {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                                        <button onClick={() => handleOpenEdit(item)} className="w-8 h-8 flex items-center justify-center bg-blue-50 text-blue-600 rounded-full hover:bg-blue-100 transition">✏️</button>
                                    )}
                                </div>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="flex justify-between items-center bg-gray-50 p-4 border-t">
                <p className="text-[10px] font-bold text-gray-400 uppercase">Records: {totalCount}</p>
                <div className="flex gap-2">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="px-4 py-1.5 bg-white border rounded-xl text-xs font-bold disabled:opacity-30">Prev</button>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="px-4 py-1.5 bg-blue-600 text-white rounded-xl text-xs font-bold disabled:opacity-30">Next</button>
                </div>
            </div>
        </div>

        {/* Mobile View */}
        <div className="md:hidden space-y-4">
            {passports.map((item) => (
                <div key={item.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-blue-600 font-mono font-bold text-[10px] bg-blue-50 px-2 py-0.5 rounded">#{item.unique_id}</span>
                        <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-bold rounded uppercase border border-blue-200">{item.status}</span>
                    </div>
                    <h3 className="font-black text-gray-800 uppercase text-lg leading-tight mb-4 flex items-center gap-2">
                        {item.name}
                        {item.is_free_medical && <span className="text-[9px] bg-green-100 text-green-700 px-1.5 py-0.5 rounded border border-green-200" title="Referred Client">🎁 Free GAMCA</span>}
                    </h3>
                    <div className="grid grid-cols-2 gap-y-4 gap-x-2 text-xs border-t border-dashed pt-4">
                        <div>
                            <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Passport No</p>
                            <p className="font-semibold text-gray-700">🛂 {item.passport_no}</p>
                        </div>
                        <div>
                            <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Entry Date</p>
                            <p className="font-semibold text-gray-700">📅 {item.date}</p>
                        </div>
                        <div>
                            <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Category</p>
                            <p className="font-extrabold text-indigo-600 uppercase">{item.category}</p>
                        </div>
                        <div>
                            <p className="text-gray-400 text-[9px] uppercase font-bold mb-1">Staff Reference</p>
                            <p className="font-bold text-gray-700 uppercase bg-gray-50 px-1 rounded inline-block">👤 {item.staff}</p>
                        </div>
                    </div>
                    <div className="mt-4 p-3 bg-red-50 rounded-xl flex justify-between items-center px-4 border border-red-100">
                        <span className="text-[10px] font-bold text-red-500 uppercase">Total Due</span>
                        <span className="font-black text-red-600">{item.due} ৳</span>
                    </div>
                    <div className="flex gap-2 mt-4">
                        <button onClick={() => handleViewScan(item.id)} className="flex-1 py-3 bg-gray-100 rounded-xl text-[11px] font-bold text-gray-600 active:scale-95 transition">Scan 👁️</button>
                        {(currentUser?.role === 'Admin' || currentUser?.role === 'HR') && (
                            <button onClick={() => handleOpenEdit(item)} className="flex-1 py-3 bg-blue-600 rounded-xl text-[11px] font-bold text-white shadow-md active:scale-95 transition">Edit ✏️</button>
                        )}
                    </div>
                </div>
            ))}
        </div>
      </div>

      {/* Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto mt-10 mb-10">
                <div className="bg-blue-600 p-6 text-white flex justify-between items-center">
                    <h2 className="font-bold uppercase tracking-widest text-sm">{isEditMode ? "Update Details" : "New Registration"}</h2>
                    <button onClick={() => setIsModalOpen(false)} className="text-white hover:opacity-70 transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-8 space-y-5 max-h-[75vh] overflow-y-auto bg-gray-50">
                    <div className="grid grid-cols-1 gap-4">
                        <div>
                            <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Full Name <span className="text-red-500">*</span></label>
                            <input required name="name" value={formData.name} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Passport No <span className="text-red-500">*</span></label>
                                <input required name="passportNo" value={formData.passportNo} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm font-mono" />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Mobile No <span className="text-red-500">*</span></label>
                                <input required name="mobile" value={formData.mobile} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Category <span className="text-red-500">*</span></label>
                                <select required name="category" value={formData.category} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none bg-white shadow-sm">
                                    <option value="">Select Job</option>
                                    {categoriesList.map((c:any, i) => <option key={i} value={c.trade}>{c.trade}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Staff Reference <span className="text-red-500">*</span></label>
                                <select required name="staff" value={formData.staff} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none bg-white shadow-sm">
                                    <option value="">Select Staff</option>
                                    {staffList.map((s:any, i) => <option key={i} value={s.name}>{s.name}</option>)}
                                </select>
                            </div>
                        </div>

                        {isFreeVisaSelected ? (
                            <div className="bg-gray-100 border border-gray-200 p-4 rounded-2xl shadow-sm opacity-70">
                                <label className="text-[10px] font-black text-gray-400 uppercase ml-1 block">🤝 Referred By (Client to Client)</label>
                                <p className="text-[11px] font-bold text-red-500 mt-2 flex items-center gap-1">
                                    🚫 Not Applicable for Free Visa Trade
                                </p>
                            </div>
                        ) : (
                            <div className="bg-green-50 border border-green-200 p-4 rounded-2xl shadow-sm">
                                <label className="text-[10px] font-black text-green-700 uppercase ml-1 mb-2 block">🤝 Referred By (Client to Client)</label>
                                <select 
                                    name="referred_by" 
                                    value={formData.referred_by} 
                                    onChange={handleInputChange} 
                                    disabled={!formData.staff}
                                    className="w-full border border-green-300 p-3 rounded-xl outline-none focus:ring-2 focus:ring-green-500 bg-white shadow-sm text-sm disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200"
                                >
                                    <option value="">{formData.staff ? "No Referral (Direct Entry)" : "Please Select Staff Reference First..."}</option>
                                    {availableReferrals.map((p:any) => (
                                        <option key={p.id} value={p.id}>{p.name} - {p.passport_no}</option>
                                    ))}
                                </select>
                                
                                {formData.referred_by && (
                                    <div className="mt-3 flex items-center gap-2 text-xs font-bold text-green-700 animate-in fade-in zoom-in">
                                        <input type="checkbox" name="is_free_medical" checked={formData.is_free_medical} onChange={handleInputChange} className="w-4 h-4 accent-green-600" />
                                        <span>🎁 Apply "Free GAMCA & Medical" Campaign</span>
                                    </div>
                                )}
                            </div>
                        )}
                        
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">Age <span className="text-red-500">*</span></label>
                                <input required type="number" name="age" value={formData.age} onChange={handleInputChange} className="w-full border p-3.5 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm" />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-gray-400 uppercase ml-1">TOTAL DUE</label>
                                <div className="w-full bg-red-50 border border-red-100 p-3.5 rounded-2xl font-black text-red-600 text-center shadow-sm">
                                    {formData.amount} ৳
                                </div>
                            </div>
                        </div>
                        
                        <div className="grid grid-cols-2 gap-4">
                            <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-3xl cursor-pointer hover:bg-white transition group">
                                <span className="text-2xl mb-1 group-hover:scale-110 transition">{uploadedFile ? "✅" : "📄"}</span>
                                <span className="text-[8px] font-black uppercase text-gray-400">Passport Scan <span className="text-red-500">*</span></span>
                                <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'passport')} className="hidden" />
                            </label>
                            <label className="flex flex-col items-center justify-center border-2 border-dashed border-gray-200 p-4 rounded-3xl cursor-pointer hover:bg-white transition group">
                                <span className="text-2xl mb-1 group-hover:scale-110 transition">{personPhoto ? "✅" : "👤"}</span>
                                <span className="text-[8px] font-black uppercase text-gray-400">Applicant Photo <span className="text-red-500">*</span></span>
                                <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'photo')} className="hidden" />
                            </label>
                        </div>
                    </div>
                    <button disabled={loading} type="submit" className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-2xl font-black shadow-xl transition-all active:scale-95 disabled:bg-gray-300">
                        {loading ? "PROCESSING..." : (isEditMode ? "UPDATE PASSPORT" : "CONFIRM REGISTRATION")}
                    </button>
                </form>
            </div>
        </div>
      )}

      {/* Image View Modal */}
      {isViewModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/95 backdrop-blur-sm" onClick={() => setIsViewModalOpen(false)}>
            <div className="relative w-full max-w-4xl flex flex-col items-center">
                <button className="absolute -top-12 right-0 text-white text-3xl">✕</button>
                {loadingScan ? (
                    <div className="text-white flex flex-col items-center font-bold uppercase tracking-widest text-xs animate-pulse">
                         Fetching Document...
                    </div>
                ) : (
                    <img src={selectedScan || ""} alt="Scan" className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl border-2 border-white/20 shadow-white/10" />
                )}
            </div>
        </div>
      )}
    </div>
  );
}