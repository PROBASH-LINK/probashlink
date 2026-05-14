// ফাইল পাথ: src/app/management/dashboard/money-receipt/NewReceiptModal.tsx
"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Search, ShieldCheck, CheckCircle2, AlertCircle, X, Lock, Calculator, Paperclip, Loader2 } from "lucide-react"; 

// 🚀 FIXED: Changed oklch to standard HEX color
const PRIMARY_COLOR_CLASS = "bg-[#059669]";

interface NewReceiptModalProps {
    onClose: () => void;
    onSuccess: () => void;
    passports: any[];
    isLedgerClosed: boolean;
    selectedCountry: string; 
}

export default function NewReceiptModal({ onClose, onSuccess, passports, isLedgerClosed, selectedCountry }: NewReceiptModalProps) {
    const todayDate = new Date().toISOString().split('T')[0];
    
    const [clientSearchTerm, setClientSearchTerm] = useState(""); 
    const [filteredPassports, setFilteredPassports] = useState<any[]>([]);
    const [showDropdown, setShowDropdown] = useState(false);
    const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);
    const [loading, setLoading] = useState(false);

    // Payment Slip Upload State
    const [receiptFile, setReceiptFile] = useState<File | null>(null);

    const [formData, setFormData] = useState({ 
        date: todayDate, 
        paymentMethod: "Cash", 
        paymentPurpose: "Visa Payment", 
        grossAmount: "", 
        chargeAmount: "",
        transactionId: "",
        note: "" 
    });

    const isNewEntry = selectedPassportInfo && selectedPassportInfo.date 
        ? new Date(selectedPassportInfo.date) >= new Date("2026-06-01") 
        : false;

    const basePrice = selectedPassportInfo ? parseFloat(selectedPassportInfo.amount || "0") : 0;
    const totalPaid = selectedPassportInfo ? parseFloat(selectedPassportInfo.paid || "0") : 0;
    const finalDue = Math.max(0, basePrice - totalPaid);
    const currentNetAmount = (parseFloat(formData.grossAmount || "0") - parseFloat(formData.chargeAmount || "0"));

    useEffect(() => {
        if (!selectedPassportInfo || formData.paymentPurpose === "Visa Payment") {
            setFormData(prev => ({ ...prev, note: "" }));
            return;
        }

        let autoAmount = "";
        
        if (formData.paymentPurpose === "Medical Fee") {
            autoAmount = selectedPassportInfo.is_medical_done ? "10000" : "20000";
        } else if (formData.paymentPurpose === "Takamol Fee") {
            autoAmount = selectedPassportInfo.is_takamol_done ? "13000" : "20000"; 
        } else if (formData.paymentPurpose === "Tasheer, Police Clearance & BMET Fee") {
            autoAmount = selectedPassportInfo.is_other_done ? "8500" : "10000"; 
        }

        const warningNote = "Non-Refundable: Once processed, this fee cannot be refunded under any circumstances.";

        setFormData(prev => ({ ...prev, grossAmount: autoAmount, chargeAmount: "", note: warningNote }));
    },[formData.paymentPurpose, selectedPassportInfo]);

    const isAmountLocked = formData.paymentPurpose !== "Visa Payment";

    const handleClientSearch = (e: any) => {
        const term = e.target.value.toLowerCase(); 
        setClientSearchTerm(e.target.value); 
        setShowDropdown(true);
        
        const filtered = passports.filter(p => 
            (p.name && p.name.toLowerCase().includes(term)) || 
            (p.passport_no && p.passport_no.toLowerCase().includes(term)) ||
            (p.unique_id && String(p.unique_id).toLowerCase().includes(term)) ||
            (p.staff && p.staff.toLowerCase().includes(term))
        );
        setFilteredPassports(filtered);
    };

    const selectPassport = (passport: any) => {
        setSelectedPassportInfo(passport);
        setClientSearchTerm(`${passport.name} (ID: ${passport.unique_id || 'N/A'})`);
        setShowDropdown(false);
        setFormData(prev => ({ ...prev, paymentPurpose: "Visa Payment", grossAmount: "", chargeAmount: "", note: "" }));
    };

    const generateVoucherNo = async () => {
        const { data: lastReceipt } = await supabase.from('money_receipts').select('voucher_no').order('id', { ascending: false }).limit(1).single();
        let nextId = 1001;
        if (lastReceipt && lastReceipt.voucher_no) {
            const parts = lastReceipt.voucher_no.split('-');
            if (parts.length === 2 && !isNaN(parseInt(parts[1]))) nextId = parseInt(parts[1]) + 1;
        }
        return `MR-${nextId}`;
    };

    const handleSubmit = async (e: any) => {
        e.preventDefault();
        if (!selectedPassportInfo) return;
    
        if(formData.date === todayDate && isLedgerClosed) {
            alert("Today's ledger is closed! You cannot process new receipts until the Admin rejects the closure.");
            return;
        }
    
        const grossAmount = parseFloat(formData.grossAmount) || 0;
        const chargeAmount = parseFloat(formData.chargeAmount) || 0;
        const netAmount = grossAmount - chargeAmount;
    
        if (netAmount <= 0) return alert("Net amount must be greater than 0.");

        if (netAmount > finalDue) {
            alert(`SECURITY ALERT 🛑\nThe candidate's current due is ${finalDue.toLocaleString()} ৳. You cannot receive more than this amount!`);
            return;
        }
    
        if (formData.paymentMethod !== "Cash" && formData.transactionId) {
            const { data: existingTrx } = await supabase.from('money_receipts').select('voucher_no').eq('transaction_id', formData.transactionId.trim()).maybeSingle();
            if (existingTrx) return alert(`Warning! This Transaction ID was already used in Voucher: ${existingTrx.voucher_no}.`);
        } else if (formData.paymentMethod !== "Cash" && !formData.transactionId) {
            return alert("Transaction ID or Slip Number is required for Bank/Online payments.");
        }

        setLoading(true);
    
        try {
            let uploadedUrl = null;
            if (receiptFile && formData.paymentMethod !== "Cash") {
                const fileExt = receiptFile.name.split('.').pop();
                const fileName = `mr_slip_${Date.now()}_${Math.floor(Math.random() * 1000)}.${fileExt}`;

                const { error: uploadError } = await supabase.storage
                    .from('receipts') 
                    .upload(fileName, receiptFile);

                if (uploadError) throw new Error("Payment Slip Upload Failed!");

                const { data: publicUrlData } = supabase.storage.from('receipts').getPublicUrl(fileName);
                uploadedUrl = publicUrlData.publicUrl;
            }

            const voucherNo = await generateVoucherNo();
        
            const { error: rError } = await supabase.from('money_receipts').insert([{
                voucher_no: voucherNo,
                date: formData.date,
                passport_id: selectedPassportInfo.id,
                passport_name: selectedPassportInfo.name,
                passport_no: selectedPassportInfo.passport_no,
                method: formData.paymentMethod,
                purpose: formData.paymentPurpose, 
                gross_amount: grossAmount,
                charge_amount: chargeAmount,
                amount: netAmount, 
                transaction_id: formData.transactionId.trim(),
                note: formData.note,
                attachment_url: uploadedUrl, 
                country: selectedCountry 
            }]);
        
            if (rError) throw rError;

            const newPaidTotal = parseFloat(selectedPassportInfo.paid || "0") + netAmount;
            const newDueTotal = parseFloat(selectedPassportInfo.amount || "0") - newPaidTotal;
            await supabase.from('passport_list').update({ paid: newPaidTotal, due: newDueTotal }).eq('id', selectedPassportInfo.id);
            
            await logActivity('ADD', 'Money Receipt', `Created Receipt ${voucherNo} for ${selectedPassportInfo.name} in ${selectedCountry} (Amount: ${netAmount} ৳)`);
            
            if (selectedPassportInfo.staff) {
                try {
                    const { data: staffData } = await supabase.from('staff_list').select('phone').eq('name', selectedPassportInfo.staff).maybeSingle();
                    if (staffData?.phone) {
                        let cleanPhone = staffData.phone.replace(/\D/g, ''); 
                        if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) cleanPhone = '88' + cleanPhone;
                        
                        const chargeDisplay = chargeAmount > 0 ? `\n🏦 Bank Charge: ${chargeAmount.toLocaleString()} ৳` : '';
                        const messageBody = `💳 *Payment Confirmation*\n\nPayment for candidate *${selectedPassportInfo.name}* (PP: ${selectedPassportInfo.passport_no}) has been successfully credited to our account.\n\n🧾 Voucher No: ${voucherNo}${chargeDisplay}\n💵 Amount: ${netAmount.toLocaleString()} ৳\n📌 Purpose: ${formData.paymentPurpose}\n📍 Country: ${selectedCountry}\n\nThank You.\nAL ISLAH INTERNATIONAL (RL-1628)`;

                        await fetch('/api/send-whatsapp', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ phone: cleanPhone, message: messageBody })
                        });
                    }
                } catch (error) { console.error("WhatsApp notification error:", error); }
            }

            if (selectedPassportInfo.referred_by && !selectedPassportInfo.referral_discount_applied && newPaidTotal >= 100000) {
                const { data: referrer } = await supabase.from('passport_list').select('id, name, amount, due, wallet_balance').eq('id', selectedPassportInfo.referred_by).single();
                const { count: refCount } = await supabase.from('passport_list').select('id', { count: 'exact', head: true }).eq('referred_by', selectedPassportInfo.referred_by).eq('referral_discount_applied', true);
                
                let discountAmount = 10000;
                if (refCount !== null && refCount >= 4) discountAmount = 15000;
    
                if (referrer) {
                    const currentDue = parseFloat(referrer.due || "0");
                    const currentAmount = parseFloat(referrer.amount || "0");
                    const currentWallet = parseFloat(referrer.wallet_balance || "0");
                    let appliedDiscount = discountAmount, addedToWallet = 0;
    
                    if (discountAmount > currentDue) {
                        addedToWallet = discountAmount - currentDue;
                        appliedDiscount = currentDue; 
                    }
    
                    await supabase.from('passport_list').update({ amount: currentAmount - appliedDiscount, due: currentDue - appliedDiscount, wallet_balance: currentWallet + addedToWallet }).eq('id', referrer.id);
                    await supabase.from('passport_list').update({ referral_discount_applied: true }).eq('id', selectedPassportInfo.id);
                    await logActivity('UPDATE', 'Referral Reward', `Applied ${appliedDiscount}৳ discount & added ${addedToWallet}৳ to Wallet for ${referrer.name}`);
                    alert(`🎉 CONGRATULATIONS! Referral Milestone Reached!\n\n1,00,000 ৳ deposited by ${selectedPassportInfo.name}.\n\n✅ Discount Applied: ${appliedDiscount} ৳\n💳 Added to Wallet: ${addedToWallet} ৳\n(Referrer: ${referrer.name})`);
                }
            }
            
            if (newDueTotal <= 0) {
                const { data: commInfo } = await supabase.from('staff_commissions').select('*').eq('passport_id', selectedPassportInfo.id).eq('status', 'LOCKED').maybeSingle();
                if (commInfo) {
                    await supabase.from('staff_commissions').update({ status: 'UNLOCKED' }).eq('id', commInfo.id);
                    await logActivity('UPDATE', 'Staff Commission', `Unlocked ${commInfo.amount}৳ commission for ${commInfo.staff_name} (PP: ${selectedPassportInfo.passport_no})`);
                    alert(`🎉 STAFF REWARD UNLOCKED!\nCommission of ${commInfo.amount}৳ is now available for ${commInfo.staff_name}.`);
                }
            }

            onSuccess();
            onClose();
        } catch (err: any) {
            alert(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto print:hidden">
            <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row my-auto animate-in zoom-in duration-200">
                
                {/* ================= LEFT SIDE: Form & Entry ================= */}
                <div className="w-full md:w-[60%] flex flex-col max-h-[85vh] overflow-y-auto">
                    <div className={`${PRIMARY_COLOR_CLASS} p-6 text-white flex justify-between items-center sticky top-0 z-10`}>
                        <span className="font-bold uppercase text-xs tracking-[0.2em]">New Money Receipt ({selectedCountry})</span>
                        <button onClick={onClose} className="md:hidden text-white/70 hover:text-white transition"><X size={20}/></button>
                    </div>

                    <form onSubmit={handleSubmit} className="p-6 space-y-5">
                        <div className="relative">
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block flex justify-between">
                                Search Client (ID/Name/Passport/Staff) <span className="text-red-500">*</span>
                            </label>
                            <input type="text" value={clientSearchTerm} onChange={handleClientSearch} required placeholder="Type to search..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 placeholder:font-medium placeholder:text-slate-300" />
                            {showDropdown && filteredPassports.length > 0 && (
                                <div className="absolute w-full mt-1 bg-white border rounded-xl shadow-xl z-20 max-h-56 overflow-y-auto">
                                    {filteredPassports.map(p => (
                                        <div key={p.id} onClick={() => selectPassport(p)} className="p-4 hover:bg-slate-50 cursor-pointer border-b last:border-0 relative">
                                            {p.is_free_medical && <span className="absolute right-4 top-4 text-[9px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-black border border-green-200">🎁 FREE GAMCA</span>}
                                            <p className="font-bold text-sm uppercase">{p.name}</p>
                                            <div className="flex justify-between items-end mt-1">
                                                <p className="text-[11px] text-slate-500 font-mono">PP: {p.passport_no}</p>
                                                {p.staff && <p className="text-[11px] font-bold text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded mx-2">Staff: {p.staff}</p>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {selectedPassportInfo && (
                            <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 animate-in fade-in">
                                <label className="text-xs font-black text-blue-600 uppercase mb-2 block flex justify-between">
                                    Payment Purpose <span className="text-red-500">*</span>
                                </label>
                                <select value={formData.paymentPurpose} onChange={(e) => setFormData({...formData, paymentPurpose: e.target.value})} className="w-full bg-white border border-blue-200 p-3.5 rounded-xl text-sm font-black text-slate-800 outline-none focus:ring-2 focus:ring-blue-500">
                                    <option value="Visa Payment">Visa Payment</option>
                                    
                                    {isNewEntry && (
                                        <>
                                            <option value="Medical Fee">Medical Fee</option>
                                            <option value="Takamol Fee">Takamol Fee</option>
                                            <option value="Tasheer, Police Clearance & BMET Fee">Tasheer, Police Clearance & BMET Fee</option>
                                        </>
                                    )}
                                </select>

                                {!isNewEntry && (
                                    <p className="text-[10px] text-blue-600 font-bold mt-2">
                                        * Old files (Before June 1, 2026) only support 'Visa Payment'.
                                    </p>
                                )}

                                {formData.paymentPurpose !== "Visa Payment" && (
                                    <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-xl flex gap-2 items-start">
                                        <AlertCircle className="text-red-600 shrink-0 mt-0.5" size={14}/>
                                        <p className="text-[10px] font-black text-red-600 leading-relaxed uppercase">
                                            Non-Refundable: Once processed, this fee cannot be refunded under any circumstances.
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                 <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Date <span className="text-red-500">*</span></label>
                                 <input type="date" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Method <span className="text-red-500">*</span></label>
                                <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500">
                                    <option>Cash</option>
                                    <option>Dutch Bangla Bank</option>
                                    <option>Islami Bank</option>
                                    <option>BRAC Bank</option>
                                    <option>Sonali Bank</option>
                                    <option>Nagad/Bkash</option>
                                </select>
                            </div>
                        </div>

                        {formData.paymentMethod !== "Cash" && (
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-black text-slate-400 uppercase mb-2 flex items-center gap-1">Transaction ID / Slip No <span className="text-red-500">*</span></label>
                                    <input type="text" required placeholder="e.g. TXN987654321" value={formData.transactionId} onChange={(e) => setFormData({...formData, transactionId: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                                </div>
                                
                                <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100">
                                    <label className="text-[10px] font-black text-blue-600 uppercase tracking-widest mb-2 flex items-center gap-1">
                                        <Paperclip size={12}/> Upload Payment Slip / Screenshot
                                    </label>
                                    <label className={`w-full flex items-center justify-center gap-2 border-2 border-dashed ${receiptFile ? 'border-blue-400 bg-white' : 'border-blue-200 hover:bg-white'} p-4 rounded-xl cursor-pointer transition-all`}>
                                        <span className="text-xs font-bold text-blue-700">{receiptFile ? receiptFile.name : "Tap to select an image..."}</span>
                                        <input type="file" accept="image/*" onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} className="hidden" />
                                    </label>
                                </div>
                            </div>
                        )}

                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 relative">
                            <div className="grid grid-cols-2 gap-4 items-center">
                                <label className="text-xs font-black text-slate-500 uppercase flex flex-col">
                                    Gross Amount
                                    {isAmountLocked && <span className="text-[9px] text-teal-600 mt-0.5 flex items-center gap-1"><Lock size={10}/> Auto Calculated</span>}
                                </label>
                                <div>
                                    <input 
                                        type="number" required placeholder="0.00" 
                                        readOnly={isAmountLocked}
                                        value={formData.grossAmount} 
                                        onChange={(e) => setFormData({...formData, grossAmount: e.target.value})} 
                                        className={`w-full border p-2 rounded-lg text-sm font-black text-slate-900 outline-none text-right transition-all ${isAmountLocked ? 'bg-slate-200 border-slate-300 cursor-not-allowed shadow-inner text-slate-500' : 'bg-white border-slate-300 focus:border-teal-500 text-teal-700'}`} 
                                    />
                                    {selectedPassportInfo && currentNetAmount > finalDue && (
                                        <p className="text-[10px] text-red-500 font-bold mt-1 text-right">⚠️ Exceeds Due: {finalDue} ৳</p>
                                    )}
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4 items-center">
                                <label className="text-xs font-black text-slate-500 uppercase">Bank/Online Charge</label>
                                <input type="number" placeholder="0.00" value={formData.chargeAmount} onChange={(e) => setFormData({...formData, chargeAmount: e.target.value})} className="w-full bg-white border border-slate-300 p-2 rounded-lg text-sm font-bold text-red-500 outline-none focus:border-teal-500 text-right" />
                            </div>
                            
                            <div className="grid grid-cols-2 gap-4 items-center pt-2 border-t border-slate-200">
                                <label className="text-xs font-black text-teal-600 uppercase">Net Amount Received</label>
                                <div className={`w-full border p-2 rounded-lg text-lg font-black text-right transition-colors ${currentNetAmount > finalDue ? 'bg-red-50 border-red-300 text-red-600' : 'bg-teal-50 border-teal-200 text-teal-700'}`}>
                                    {currentNetAmount.toLocaleString()} ৳
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Note / Remarks</label>
                            <textarea 
                                placeholder="Write a note..." 
                                value={formData.note} 
                                onChange={(e) => setFormData({...formData, note: e.target.value})} 
                                className={`w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold h-16 outline-none focus:ring-2 focus:ring-teal-500 transition-colors ${formData.note.includes('Non-Refundable') ? 'text-red-600' : 'text-slate-700'}`} 
                            />
                        </div>
                        
                        <button disabled={currentNetAmount > finalDue || loading} type="submit" className={`w-full mt-2 ${PRIMARY_COLOR_CLASS} disabled:bg-slate-400 text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-[0.98] transition-all flex justify-center items-center gap-2`}>
                            {loading ? <Loader2 className="animate-spin" size={18}/> : <><ShieldCheck size={18}/> Confirm & Save Payment</>}
                        </button>
                    </form>
                </div>

                {/* ================= RIGHT SIDE: Anti-Corruption Breakdown ================= */}
                <div className="w-full md:w-[40%] bg-slate-900 p-6 md:p-8 flex flex-col relative overflow-hidden">
                    <button onClick={onClose} className="hidden md:block absolute top-6 right-6 text-slate-400 hover:text-white transition-colors"><X size={24}/></button>
                    <div className="absolute -top-20 -right-20 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"></div>

                    <div className="flex items-center gap-2 mb-4 mt-8 md:mt-0">
                        <Calculator className="text-teal-400" size={24}/>
                        <h2 className="text-lg font-black text-white tracking-wider">Calculation Details</h2>
                    </div>

                    {selectedPassportInfo ? (
                        <div className="flex-1 flex flex-col justify-center space-y-4">
                            
                            {formData.paymentPurpose !== "Visa Payment" ? (
                                <div className="bg-teal-900/40 border border-teal-500/30 rounded-2xl p-5 space-y-3 animate-in fade-in">
                                    <p className="text-[10px] font-bold text-teal-400 uppercase tracking-widest border-b border-teal-500/30 pb-2">
                                        {formData.paymentPurpose} Logic
                                    </p>
                                    
                                    {formData.paymentPurpose === "Medical Fee" && (
                                        <>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Base Medical Fee</span>
                                                <span>20,000 ৳</span>
                                            </div>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Registration Status</span>
                                                {selectedPassportInfo.is_medical_done ? (
                                                    <span className="text-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 10,000 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-slate-500">- 0 ৳ (Not Done)</span>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    {formData.paymentPurpose === "Takamol Fee" && (
                                        <>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Base Takamol Fee</span>
                                                <span>20,000 ৳</span>
                                            </div>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Registration Status</span>
                                                {selectedPassportInfo.is_takamol_done ? (
                                                    <span className="text-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 7,000 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-slate-500">- 0 ৳ (Not Done)</span>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    {formData.paymentPurpose === "Tasheer, Police Clearance & BMET Fee" && (
                                        <>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Base Tasheer/BMET Fee</span>
                                                <span>10,000 ৳</span>
                                            </div>
                                            <div className="flex justify-between text-xs font-bold text-slate-300">
                                                <span>Registration Status</span>
                                                {selectedPassportInfo.is_other_done ? (
                                                    <span className="text-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 1,500 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-slate-500">- 0 ৳ (Not Done)</span>
                                                )}
                                            </div>
                                        </>
                                    )}

                                    <div className="flex justify-between text-sm font-black text-white pt-2 border-t border-teal-500/30">
                                        <span>System Locked Payable</span>
                                        <span className="flex items-center gap-1"><Lock size={14}/> {formData.grossAmount || 0} ৳</span>
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 text-center">
                                    <p className="text-xs font-bold text-slate-400">Visa Payment Mode Active</p>
                                    <p className="text-[10px] text-slate-500 mt-1">Manual amount entry is enabled.</p>
                                </div>
                            )}

                            <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 space-y-3 mt-4">
                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b border-slate-700 pb-2">Overall Passport Status</p>
                                <div className="flex justify-between items-center text-slate-300 text-sm">
                                    <span className="font-semibold text-slate-400">Locked Package Price</span>
                                    <span className="font-black text-white">{basePrice.toLocaleString()} ৳</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold text-teal-400 pt-1">
                                    <span className="flex items-center gap-1"><CheckCircle2 size={12}/> Already Paid</span>
                                    <span>{totalPaid.toLocaleString()} ৳</span>
                                </div>
                            </div>

                            <div className="bg-red-500/10 border border-red-500/20 p-5 rounded-2xl text-center mt-4">
                                <p className="text-[10px] font-bold text-red-400/80 uppercase tracking-widest mb-1">Total Current Due</p>
                                <h1 className="text-4xl font-black text-red-400 tracking-tighter">
                                    {finalDue.toLocaleString()} <span className="text-xl font-medium">৳</span>
                                </h1>
                            </div>

                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center">
                            <Search size={48} className="text-slate-700 mb-4 opacity-50"/>
                            <p className="text-slate-400 font-bold text-sm">Select a candidate to load auto-calculation logic.</p>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}