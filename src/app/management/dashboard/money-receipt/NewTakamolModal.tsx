"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { toast } from "react-hot-toast";
import { UploadCloud, Loader2 } from "lucide-react"; // Icons for upload

export default function NewTakamolModal({ passports, isLedgerClosed, onClose, onSuccess }: any) {
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  
  // States for Takamol Form
  const [selectedPassports, setSelectedPassports] = useState<any[]>([]);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [searchQuery, setSearchTerm] = useState("");
  
  // 🎯 New Additional States
  const [transactionId, setTransactionId] = useState("");
  const [remarks, setRemarks] = useState("");
  const [attachmentUrl, setAttachmentUrl] = useState("");

  const handleSelectPassport = (passport: any) => {
    if (!selectedPassports.find(p => p.id === passport.id)) {
        setSelectedPassports([...selectedPassports, passport]);
    }
    setSearchTerm("");
  };

  const handleRemovePassport = (id: number) => {
      setSelectedPassports(selectedPassports.filter(p => p.id !== id));
  };

  // 🎯 File Upload Handler for Slips
  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    setUploading(true);
    const file = event.target.files[0];
    const cleanName = file.name.replace(/[^a-zA-Z0-9.\-_]/g, '');
    const fileName = `takamol_${Date.now()}_${cleanName}`;
    
    const { error: uploadError } = await supabase.storage.from('passport_docs').upload(`takamol/${fileName}`, file);
    
    if (!uploadError) {
        const { data: { publicUrl } } = supabase.storage.from('passport_docs').getPublicUrl(`takamol/${fileName}`);
        setAttachmentUrl(publicUrl);
        toast.success("Slip uploaded successfully!");
    } else {
        toast.error("Failed to upload slip.");
    }
    setUploading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLedgerClosed) {
        toast.error("আজকের লেজার ক্লোজ করা হয়েছে! নতুন এন্ট্রি করতে এডমিনকে বলুন লেজার Reject করতে।");
        return;
    }
    if (selectedPassports.length === 0) {
        toast.error("Please select at least one passport!");
        return;
    }

    setLoading(true);
    const totalAmount = parseFloat(amount || "0");
    const passportData = JSON.stringify(selectedPassports.map(p => ({ id: p.id, name: p.name, passport_no: p.passport_no })));
    const todayDate = new Date().toISOString().split('T')[0];

    // অটোমেটিক টাইটেল জেনারেট (সিঙ্গেল হলে নাম, একাধিক হলে ব্যাচ)
    const autoTitle = selectedPassports.length === 1 
        ? `Takamol: ${selectedPassports[0].name}` 
        : `Takamol Batch (${selectedPassports.length} Persons)`;

    const insertData = {
        title: autoTitle, 
        date: todayDate,
        amount: totalAmount,
        method,
        passports: passportData,
        transaction_id: transactionId || null,   // 🎯 New field
        remarks: remarks || null,                // 🎯 New field
        attachment: attachmentUrl || null        // 🎯 New field
    };

    const { error } = await supabase.from('takamol_payments').insert(insertData);

    if (!error) {
        await logActivity('INSERT', 'Takamol Payment', `Added ${autoTitle} (${totalAmount} ৳) via ${method}`);
        toast.success("Takamol Payment saved successfully!");
        onSuccess();
        onClose();
    } else {
        toast.error("Error saving payment.");
        console.error(error);
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in overflow-y-auto">
        <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden my-auto">
            
            <div className="px-6 py-5 border-b flex justify-between items-center bg-amber-500 text-white">
                <h3 className="font-black text-lg uppercase tracking-wide">💼 Add Takamol Payment</h3>
                <button onClick={onClose} className="hover:text-red-200 transition text-xl font-bold">✕</button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto scrollbar-hide">
                
                <div className="relative">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Select Candidates (Single/Multiple) *</label>
                    <input type="text" value={searchQuery} onChange={e=>setSearchTerm(e.target.value)} className="w-full border p-3 rounded-xl font-medium text-sm bg-slate-50 outline-none focus:border-amber-500" placeholder="Search by name or passport..." />
                    
                    {/* Live Search Dropdown */}
                    {searchQuery && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-40 overflow-y-auto">
                            {passports.filter(p => (p.name.toLowerCase().includes(searchQuery.toLowerCase()) || p.passport_no.toLowerCase().includes(searchQuery.toLowerCase()))).map(p => (
                                <div key={p.id} onClick={() => handleSelectPassport(p)} className="p-3 hover:bg-amber-50 cursor-pointer border-b text-sm font-bold text-slate-700">
                                    {p.name} <span className="text-[10px] font-mono text-slate-400 ml-2">{p.passport_no}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Selected Candidates Badges */}
                {selectedPassports.length > 0 && (
                    <div className="flex flex-wrap gap-2 p-3 bg-amber-50 rounded-xl border border-amber-100">
                        {selectedPassports.map(p => (
                            <span key={p.id} className="bg-white border border-amber-200 text-amber-800 text-[10px] font-bold px-2 py-1 rounded-md flex items-center gap-1 shadow-sm">
                                {p.name} <button type="button" onClick={() => handleRemovePassport(p.id)} className="text-red-500 hover:text-red-700 ml-1 font-black">✕</button>
                            </span>
                        ))}
                    </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Total Amount (৳) *</label>
                        <input required type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="w-full border p-3 rounded-xl font-black text-lg bg-slate-50 outline-none focus:border-amber-500 text-slate-900" placeholder="0" />
                    </div>
                    <div>
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Payment Method *</label>
                        <select value={method} onChange={e=>setMethod(e.target.value)} className="w-full border p-3 rounded-xl font-bold text-sm bg-slate-50 outline-none focus:border-amber-500 cursor-pointer">
                            <option value="Cash">Cash</option>
                            <option value="Bank Transfer">Bank Transfer</option>
                            <option value="Mobile Banking">Mobile Banking</option>
                        </select>
                    </div>
                </div>

                {/* 🎯 Conditional Fields based on Payment Method */}
                {method !== "Cash" && (
                    <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2">
                        <div className="col-span-2">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Transaction ID / Slip No *</label>
                            <input required type="text" value={transactionId} onChange={e=>setTransactionId(e.target.value)} className="w-full border p-3 rounded-xl font-bold text-sm bg-slate-50 outline-none focus:border-amber-500 text-slate-700 font-mono" placeholder="Enter TxID or Slip number..." />
                        </div>
                        <div className="col-span-2">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Upload Attachment (Slip/Screenshot)</label>
                            <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 text-center bg-slate-50 hover:bg-white transition relative">
                                {uploading ? (
                                    <div className="flex justify-center items-center gap-2 text-slate-500"><Loader2 className="animate-spin" size={16} /> Uploading...</div>
                                ) : attachmentUrl ? (
                                    <div className="text-emerald-600 font-bold text-xs flex items-center justify-center gap-2">✅ Attachment Uploaded Successfully</div>
                                ) : (
                                    <>
                                        <UploadCloud size={24} className="mx-auto text-slate-400 mb-1" />
                                        <span className="text-xs font-bold text-slate-500">Click to upload payment slip</span>
                                        <input type="file" accept="image/*,application/pdf" onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">Note / Remarks (Optional)</label>
                    <input type="text" value={remarks} onChange={e=>setRemarks(e.target.value)} className="w-full border p-3 rounded-xl font-medium text-sm bg-slate-50 outline-none focus:border-amber-500 text-slate-700" placeholder="Any special note..." />
                </div>

                {/* Smart Auto-Calculation Alert */}
                {amount && selectedPassports.length > 0 && (
                    <div className="bg-blue-50 text-blue-800 p-3 rounded-xl border border-blue-100 text-xs font-medium text-center">
                        Selected: <span className="font-black">{selectedPassports.length} Persons</span> | Cost Per Person: <span className="font-black text-blue-600">{Math.round(parseFloat(amount) / selectedPassports.length).toLocaleString()} ৳</span>
                    </div>
                )}

                <button disabled={loading || uploading} type="submit" className="w-full bg-amber-500 hover:bg-amber-600 text-white py-4 rounded-xl font-black uppercase tracking-widest transition-all shadow-lg active:scale-95 flex justify-center items-center">
                    {loading ? "Processing..." : "Save Bulk Payment"}
                </button>
            </form>
        </div>
    </div>
  );
}