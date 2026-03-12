"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";

const PRIMARY_COLOR_CLASS = "bg-[oklch(0.63_0.19_147.2)]";

interface NewReceiptModalProps {
    onClose: () => void;
    onSuccess: () => void;
    passports: any[];
    isLedgerClosed: boolean;
}

export default function NewReceiptModal({ onClose, onSuccess, passports, isLedgerClosed }: NewReceiptModalProps) {
    const todayDate = new Date().toISOString().split('T')[0];
    
    const[clientSearchTerm, setClientSearchTerm] = useState(""); 
    const[filteredPassports, setFilteredPassports] = useState<any[]>([]);
    const [showDropdown, setShowDropdown] = useState(false);
    const [selectedPassportInfo, setSelectedPassportInfo] = useState<any>(null);
    const[uploadedFile, setUploadedFile] = useState<string | null>(null);

    const [formData, setFormData] = useState({ 
        date: todayDate, 
        paymentMethod: "Cash", 
        grossAmount: "", 
        chargeAmount: "",
        transactionId: "",
        note: "" 
    });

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
    };

    const handleFileChange = (e: any) => {
        const file = e.target.files[0];
        if (file) {
          const reader = new FileReader();
          reader.onloadend = () => setUploadedFile(reader.result as string);
          reader.readAsDataURL(file);
        }
    };

    const generateVoucherNo = async () => {
        const { data: lastReceipt } = await supabase
            .from('money_receipts')
            .select('voucher_no')
            .order('id', { ascending: false })
            .limit(1)
            .single();
        
        let nextId = 1001;
        if (lastReceipt && lastReceipt.voucher_no) {
            const parts = lastReceipt.voucher_no.split('-');
            if (parts.length === 2 && !isNaN(parseInt(parts[1]))) {
                nextId = parseInt(parts[1]) + 1;
            }
        }
        return `MR-${nextId}`;
    };

    const handleSubmit = async (e: any) => {
        e.preventDefault();
        if (!selectedPassportInfo) return;
    
        if(formData.date === todayDate && isLedgerClosed) {
            alert("আজকের লেজার ইতিমধ্যে ক্লোজ করা হয়েছে! এডমিন রিজেক্ট না করা পর্যন্ত নতুন রিসিট কাটা যাবে না।");
            return;
        }
    
        const grossAmount = parseFloat(formData.grossAmount) || 0;
        const chargeAmount = parseFloat(formData.chargeAmount) || 0;
        const netAmount = grossAmount - chargeAmount;
    
        if (netAmount <= 0) {
            alert("Net amount must be greater than 0");
            return;
        }
    
        if (formData.paymentMethod !== "Cash" && formData.transactionId) {
            const { data: existingTrx } = await supabase
                .from('money_receipts')
                .select('voucher_no')
                .eq('transaction_id', formData.transactionId.trim())
                .maybeSingle();
            
            if (existingTrx) {
                alert(`এলার্ট! এই স্লিপ/TrxID টি আগে একবার ব্যবহার করা হয়েছে (Voucher: ${existingTrx.voucher_no} এ)।`);
                return; 
            }
        } else if (formData.paymentMethod !== "Cash" && !formData.transactionId) {
            alert("Transaction ID or Slip Number is required for Bank/Online payments.");
            return;
        }
    
        const voucherNo = await generateVoucherNo();
    
        const { error: rError } = await supabase.from('money_receipts').insert([{
          voucher_no: voucherNo,
          date: formData.date,
          passport_id: selectedPassportInfo.id,
          passport_name: selectedPassportInfo.name,
          passport_no: selectedPassportInfo.passport_no,
          method: formData.paymentMethod,
          gross_amount: grossAmount,
          charge_amount: chargeAmount,
          amount: netAmount, 
          transaction_id: formData.transactionId.trim(),
          note: formData.note,
          attachment: uploadedFile
        }]);
    
        if (!rError) {
            const newPaidTotal = parseFloat(selectedPassportInfo.paid || "0") + netAmount;
            const newDueTotal = parseFloat(selectedPassportInfo.amount || "0") - newPaidTotal;
            await supabase.from('passport_list').update({ paid: newPaidTotal, due: newDueTotal }).eq('id', selectedPassportInfo.id);
            
            await logActivity('ADD', 'Money Receipt', `Created Receipt ${voucherNo} for ${selectedPassportInfo.name} (Amount: ${netAmount} ৳)`);
            

            // ==========================================
            // STAFF WHATSAPP NOTIFICATION LOGIC START
            // ==========================================
            if (selectedPassportInfo.staff) {
                try {
                    // ১. ডেটাবেসের 'staff_list' টেবিল থেকে ফোন নম্বর আনা 
                    const { data: staffData } = await supabase
                        .from('staff_list') 
                        .select('phone') 
                        // যদি passport_list টেবিলে স্টাফের username সেভ করা থাকে, তাহলে 'name' এর জায়গায় 'username' দিবেন
                        .eq('name', selectedPassportInfo.staff) 
                        .maybeSingle();

                    let staffPhone = staffData?.phone;

                    if (staffPhone) {
                        // ২. ফোন নম্বর ফরমেটিং: 01... থাকলে শুরুতে 88 যুক্ত করা
                        let cleanPhone = staffPhone.replace(/\D/g, ''); // সব স্পেস বা ড্যাশ বাদ দেওয়া
                        if (cleanPhone.length === 11 && cleanPhone.startsWith('01')) {
                            cleanPhone = '88' + cleanPhone;
                        }

                        // ৩. PDF জেনারেট লিংক
                        const receiptLink = `${window.location.origin}/money-receipt`; 
                        
                        // ৪. মেসেজের বডি তৈরি
                        const messageBody = `💳 *পেমেন্ট কনফার্মেশন*\n\nআপনার ক্যান্ডিডেট *${selectedPassportInfo.name}* (PP: ${selectedPassportInfo.passport_no})-এর পেমেন্ট আমাদের একাউন্টে যুক্ত হয়েছে। পেমেন্ট রিসিভ করার জন্য আপনাকে ধন্যবাদ।\n\n🧾 ভাউচার নম্বর: ${voucherNo}\n💵 টাকার পরিমাণ: ${netAmount.toLocaleString()} ৳\n📥 রিসিট ডাউনলোড: ${receiptLink}\n\nAL ISLAH INTERNATIONAL (RL-1628)`;

                        // ৫. API কল করা
                        await fetch('/api/send-whatsapp', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                phone: cleanPhone,
                                message: messageBody
                            })
                        });
                    } else {
                        console.log("স্টাফের ফোন নম্বর ডেটাবেসে পাওয়া যায়নি।");
                    }
                } catch (error) {
                    console.error("WhatsApp notification error:", error);
                }
            }
            // ==========================================
            // STAFF WHATSAPP NOTIFICATION LOGIC END
            // ==========================================


            // === REFERRAL DISCOUNT & DIGITAL WALLET LOGIC ===
            if (selectedPassportInfo.referred_by && !selectedPassportInfo.referral_discount_applied && newPaidTotal >= 100000) {
                
                const { data: referrer } = await supabase.from('passport_list')
                    .select('id, name, amount, due, wallet_balance')
                    .eq('id', selectedPassportInfo.referred_by)
                    .single();
                
                const { count: refCount } = await supabase.from('passport_list').select('id', { count: 'exact', head: true })
                    .eq('referred_by', selectedPassportInfo.referred_by)
                    .eq('referral_discount_applied', true);
                
                let discountAmount = 10000;
                if (refCount !== null && refCount >= 4) {
                    discountAmount = 15000;
                }
    
                if (referrer) {
                    const currentDue = parseFloat(referrer.due || "0");
                    const currentAmount = parseFloat(referrer.amount || "0");
                    const currentWallet = parseFloat(referrer.wallet_balance || "0");
    
                    let appliedDiscount = discountAmount;
                    let addedToWallet = 0;
    
                    if (discountAmount > currentDue) {
                        addedToWallet = discountAmount - currentDue;
                        appliedDiscount = currentDue; 
                    }
    
                    const refNewDue = currentDue - appliedDiscount;
                    const refNewAmount = currentAmount - appliedDiscount; 
                    const refNewWallet = currentWallet + addedToWallet;
                    
                    await supabase.from('passport_list').update({ 
                        amount: refNewAmount, 
                        due: refNewDue,
                        wallet_balance: refNewWallet
                    }).eq('id', referrer.id);
                    
                    await supabase.from('passport_list').update({ referral_discount_applied: true }).eq('id', selectedPassportInfo.id);
    
                    await logActivity('UPDATE', 'Referral Reward', `Applied ${appliedDiscount}৳ discount & added ${addedToWallet}৳ to Wallet for ${referrer.name}`);
                    
                    alert(`🎉 CONGRATULATIONS! Referral Milestone Reached!\n\n1,00,000 ৳ deposited by ${selectedPassportInfo.name}.\n\n✅ Discount Applied: ${appliedDiscount} ৳\n💳 Added to Digital Wallet: ${addedToWallet} ৳\n(Referrer: ${referrer.name})`);
                }
            }
            
            // === STAFF COMMISSION UNLOCKER ===
            if (newDueTotal <= 0) {
                const { data: commInfo } = await supabase
                    .from('staff_commissions')
                    .select('*')
                    .eq('passport_id', selectedPassportInfo.id)
                    .eq('status', 'LOCKED')
                    .maybeSingle();
    
                if (commInfo) {
                    await supabase.from('staff_commissions')
                        .update({ status: 'UNLOCKED' })
                        .eq('id', commInfo.id);
    
                    await logActivity('UPDATE', 'Staff Commission', `Unlocked ${commInfo.amount}৳ commission for ${commInfo.staff_name} (Passport: ${selectedPassportInfo.passport_no})`);
                    
                    alert(`🎉 STAFF REWARD UNLOCKED!\n\nPassport is fully paid.\nCommission of ${commInfo.amount}৳ is now available for ${commInfo.staff_name}.`);
                }
            }

            onSuccess();
            onClose();
        } else {
            alert("Error saving receipt.");
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto print:hidden">
            <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in duration-200 my-auto mt-10 mb-10">
                <div className={`${PRIMARY_COLOR_CLASS} p-6 text-white flex justify-between items-center`}>
                    <span className="font-bold uppercase text-xs tracking-[0.2em]">New Money Receipt</span>
                    <button onClick={onClose} className="text-white/70 hover:text-white transition">✕</button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                    <div className="relative">
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Search Client (ID/Name/Passport/Staff)</label>
                        <input type="text" value={clientSearchTerm} onChange={handleClientSearch} required placeholder="Type to search..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800 outline-none focus:ring-2 focus:ring-teal-500 placeholder:font-medium placeholder:text-slate-300" />
                        {showDropdown && filteredPassports.length > 0 && (
                            <div className="absolute w-full mt-1 bg-white border rounded-xl shadow-xl z-20 max-h-40 overflow-y-auto">
                                {filteredPassports.map(p => (
                                    <div key={p.id} onClick={() => selectPassport(p)} className="p-4 hover:bg-slate-50 cursor-pointer border-b last:border-0 relative">
                                        {p.is_free_medical && <span className="absolute right-4 top-4 text-[9px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-black border border-green-200">🎁 FREE GAMCA</span>}
                                        <p className="font-bold text-sm uppercase">{p.name}</p>
                                        <div className="flex justify-between items-end mt-1">
                                            <p className="text-[11px] text-slate-500 font-mono">PP: {p.passport_no}</p>
                                            {p.staff && <p className="text-[11px] font-bold text-blue-600 uppercase bg-blue-50 px-2 py-0.5 rounded mx-2">Staff: {p.staff}</p>}
                                            <p className="text-[11px] text-teal-600 font-mono font-bold">ID: {p.unique_id}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                             <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Date</label>
                             <input type="date" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800" />
                        </div>
                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Method</label>
                            <select value={formData.paymentMethod} onChange={(e) => setFormData({...formData, paymentMethod: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-lg font-black text-slate-800">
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
                        <div>
                            <label className="text-xs font-black text-slate-400 uppercase mb-2 block flex items-center gap-1">Transaction ID / Slip No <span className="text-red-500">*</span></label>
                            <input type="text" required placeholder="e.g. TXN987654321" value={formData.transactionId} onChange={(e) => setFormData({...formData, transactionId: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold text-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                        </div>
                    )}
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 relative">
                        {selectedPassportInfo && selectedPassportInfo.referred_by && !selectedPassportInfo.referral_discount_applied && (
                            <div className="absolute -top-3 right-4 bg-yellow-100 border border-yellow-300 text-yellow-800 text-[9px] px-2 py-1 rounded font-black uppercase shadow-sm">
                                Total Paid: {selectedPassportInfo.paid || 0} ৳ (Target: 1 Lakh)
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4 items-center">
                            <label className="text-xs font-black text-slate-500 uppercase">Gross Amount (Sent)</label>
                            <input type="number" required placeholder="0.00" value={formData.grossAmount} onChange={(e) => setFormData({...formData, grossAmount: e.target.value})} className="w-full bg-white border border-slate-300 p-2 rounded-lg text-sm font-bold text-slate-900 outline-none focus:border-teal-500 text-right" />
                        </div>
                        <div className="grid grid-cols-2 gap-4 items-center">
                            <label className="text-xs font-black text-slate-500 uppercase">Bank/Online Charge</label>
                            <input type="number" placeholder="0.00" value={formData.chargeAmount} onChange={(e) => setFormData({...formData, chargeAmount: e.target.value})} className="w-full bg-white border border-slate-300 p-2 rounded-lg text-sm font-bold text-red-500 outline-none focus:border-teal-500 text-right" />
                        </div>
                        <div className="grid grid-cols-2 gap-4 items-center pt-2 border-t border-slate-200">
                            <label className="text-xs font-black text-teal-600 uppercase">Net Amount Received</label>
                            <div className="w-full bg-teal-50 border border-teal-200 p-2 rounded-lg text-lg font-black text-teal-700 text-right">
                                {(parseFloat(formData.grossAmount || "0") - parseFloat(formData.chargeAmount || "0")).toLocaleString()} ৳
                            </div>
                        </div>
                    </div>
                    <div>
                        <label className="text-xs font-black text-slate-400 uppercase mb-2 block">Note / Remarks</label>
                        <textarea placeholder="Write a note..." value={formData.note} onChange={(e) => setFormData({...formData, note: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl text-sm font-bold text-slate-700 h-20 outline-none focus:ring-2 focus:ring-teal-500" />
                    </div>
                    <div className="border-2 border-dashed border-slate-200 p-4 rounded-xl text-center bg-slate-50 relative hover:bg-slate-100 transition">
                        <input type="file" onChange={handleFileChange} className="absolute inset-0 opacity-0 cursor-pointer" />
                        <span className="text-xs font-bold text-slate-500 uppercase">{uploadedFile ? "✅ File Attached" : "📁 Upload Attachment (Slip)"}</span>
                    </div>
                    <button type="submit" className={`w-full mt-2 ${PRIMARY_COLOR_CLASS} text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-[0.98] transition-all`}>Confirm & Save Payment</button>
                </form>
            </div>
        </div>
    );
}