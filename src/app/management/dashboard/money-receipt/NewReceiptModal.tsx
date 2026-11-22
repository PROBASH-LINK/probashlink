"use client";
import {passportRecord, type PassportRecord} from '@/components/passports/passport-types';
import {accountLabel,type AccountView} from '@/lib/receipt-accounts/model';
import {uploadLegacyDocument} from '@/lib/documents/legacy-client';
import {derivePassportBalance} from '@/lib/finance/passport-balance';
import {definitiveReceiptFailure,matchesReceiptPassport,matchesSavedLegacyReceipt,receiptAmounts,receiptCreationAcknowledged,receiptSearchTerm,recordedPassportDue,
    type LegacyReceiptDraft,type PendingReceiptSubmission} from '@/lib/finance/receipt-workflow';
import { sendOfficialNotification } from "@/lib/operations/notification-client";

import { useRef, useState, useCallback, useSyncExternalStore } from "react";
import { supabase } from "@/lib/supabase";
import { logActivity } from "@/lib/activityLogger";
import { Search, ShieldCheck, CheckCircle2, AlertCircle, X, Lock, Calculator, Paperclip, Loader2 } from "lucide-react";

const PRIMARY_COLOR_CLASS = "bg-[#059669]";

import {companies,hasCompanyFinance,type CompanyId} from '@/lib/companies/catalog';
import type {OperationsAdapter} from '@/lib/companies/srp-operations';
const companyFeeReview = (name:string)=>`${name}-এর এই receipt-এ শুধু Visa Payment নেওয়া যাবে। Medical Fee, Takamol Fee এবং Tasheer, Police Clearance & BMET Fee-এর আলাদা হিসাবের জন্য HR/Admin-এর পর্যালোচনা প্রয়োজন। এগুলো ভিসার balance-এ যোগ করবেন না। Standalone Paid Services-এর হিসাব আলাদা।`;
const receiptPassport=(row:Record<string,unknown>):PassportRecord=>({...passportRecord(row),due:recordedPassportDue(row.due)});
interface NewReceiptModalProps {
    company:CompanyId;
    workspace?:OperationsAdapter;
    postingAccounts?:AccountView[];
    postingActorId?:string;
    onClose: () => void;
    onSuccess: () => void;
    passports: Record<string, unknown>[];
    isLedgerClosed: boolean;
    selectedCountry: string;
    pendingSubmission: PendingReceiptSubmission|null;
    onPendingSubmission: (pending:PendingReceiptSubmission|null)=>void;
}

export default function NewReceiptModal({ company, onClose, onSuccess, passports, isLedgerClosed, selectedCountry,workspace,postingAccounts,postingActorId,pendingSubmission,onPendingSubmission }: NewReceiptModalProps) {
    if(company==='alislah'?workspace!==undefined:workspace?.company!==company||postingAccounts!==undefined)throw Error('Receipt workspace agency mismatch.');
    const isolatedVisaReceipt=Boolean(workspace)&&(hasCompanyFinance(company)||company==='thawabet');
    const feeReview=companyFeeReview(companies[company].name);
    const submissionBusy=useRef(false);
    const posting=postingAccounts!==undefined;
    const attempt=useRef<{id:string;payload:string}|null>(null);
    const proofRef=useRef<{requestId:string;file:File;id:string}|null>(null);
    const [uncertain,setUncertain]=useState(false);
    const pendingKey=postingActorId?`probashlink:receipt-pending:${postingActorId}`:null;
    const readPending = useCallback(() => {
        if (!posting || !pendingKey) return null;
        try { return localStorage.getItem(pendingKey); } catch { return 'unavailable'; }
    }, [posting, pendingKey]);
    const subscribePending = useCallback((notify: () => void) => {
        window.addEventListener('storage', notify);
        window.addEventListener('probashlink:receipt-pending-change', notify);
        return () => {window.removeEventListener('storage', notify);window.removeEventListener('probashlink:receipt-pending-change', notify);};
    }, []);
    const pendingRequest = useSyncExternalStore(subscribePending, readPending, () => null);
    const notifyPending = () => window.dispatchEvent(new Event('probashlink:receipt-pending-change'));
    const clearPending=()=>{if(pendingKey)localStorage.removeItem(pendingKey);notifyPending();setUncertain(false);};
    const recoverPending=async()=>{
        if(!pendingRequest||submissionBusy.current)return;
        submissionBusy.current=true;setLoading(true);
        try{
            const body=JSON.parse(pendingRequest);
            if(body.company!=='alislah'||typeof body.requestId!=='string'||!body.receipt)throw Error('সংরক্ষণের তথ্য পড়া যাচ্ছে না। নতুন রিসিপ্টের আগে Master-কে হিসাব মিলিয়ে দিতে বলুন।');
            const check=await fetch(`/api/receipt-accounts/receipts?requestId=${encodeURIComponent(body.requestId)}`,{cache:'no-store'}),known=await check.json();
            if(!check.ok)throw Error('আগের সংরক্ষণ যাচাই হয়নি। নতুন রিসিপ্ট না করে আবার চেষ্টা করুন।');
            if(!known.receipt){
                const retry=await fetch('/api/receipt-accounts/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:pendingRequest});
                const result=await retry.json().catch(()=>null);
                if(!retry.ok||!result?.receipt)throw Error('সংরক্ষণ নিশ্চিত হয়নি। একই রিসিপ্ট নিরাপদে আবার যাচাই করা যাবে।');
            }
            clearPending();alert('রিসিপ্ট কার্যকর হয়েছে; হিসাবে একবারই যোগ হয়েছে।');onSuccess();onClose();
        }catch(error){alert(error instanceof Error?error.message:'সংরক্ষণ যাচাই হয়নি।');}
        finally{submissionBusy.current=false;setLoading(false);}
    };
    const [selectedAccountId,setSelectedAccountId]=useState(postingAccounts?.[0]?.id??'');
    const searchSequence=useRef(0);
    const todayDate = workspace||posting?new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Dhaka'}):new Date().toISOString().split('T')[0];

    const [clientSearchTerm, setClientSearchTerm] = useState("");
    const [filteredPassports, setFilteredPassports] = useState<PassportRecord[]>([]);
    const [showDropdown, setShowDropdown] = useState(false);
    const [passportSearchMessage,setPassportSearchMessage]=useState('');
    const [selectedPassportInfo, setSelectedPassportInfo] = useState<PassportRecord | null>(null);
    const [loading, setLoading] = useState(false);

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

    const paymentIsCash=posting?postingAccounts?.find(account=>account.id===selectedAccountId)?.kind==='CASH':formData.paymentMethod==='Cash';
    const balance = derivePassportBalance(selectedPassportInfo ?? {});
    const basePrice = balance.amount;
    const totalPaid = balance.paid;
    const finalDue = balance.receivable;
    const recordedDue = recordedPassportDue(selectedPassportInfo?.due);
    const payment = receiptAmounts(formData.grossAmount,formData.chargeAmount);
    const exceedsLimit = payment!==null&&finalDue!==null&&payment.net>finalDue;

    const isEligibleForPaymentPurpose = basePrice !== null && basePrice > 431500;

    const selectPaymentPurpose = (paymentPurpose: string) => {
        if (!selectedPassportInfo || paymentPurpose === 'Visa Payment') {
            setFormData(previous => ({...previous, paymentPurpose, note: ''}));
            return;
        }
        const autoAmount = paymentPurpose === 'Medical Fee' ? (selectedPassportInfo.is_medical_done ? '10000' : '20000')
            : paymentPurpose === 'Takamol Fee' ? (selectedPassportInfo.is_takamol_done ? '13000' : '20000')
            : paymentPurpose === 'Tasheer, Police Clearance & BMET Fee' ? (selectedPassportInfo.is_other_done ? '8500' : '10000') : '';
        setFormData(previous => ({...previous, paymentPurpose, grossAmount: autoAmount, chargeAmount: '', note: 'Non-Refundable: Once processed, this fee cannot be refunded under any circumstances.'}));
    };

    const isAmountLocked = formData.paymentPurpose !== "Visa Payment";

    const handleClientSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
        const input=receiptSearchTerm(e.target.value),term=input.toLowerCase(),sequence=++searchSequence.current;
        setClientSearchTerm(e.target.value);
        setSelectedPassportInfo(null);
        setShowDropdown(Boolean(input));
        setFilteredPassports([]);
        setPassportSearchMessage('');
        if(!input)return;
        if(workspace){
            setPassportSearchMessage('Searching passports…');
            workspace.read('passport-search',undefined,input).then(result=>{
                if(searchSequence.current!==sequence)return;
                if(result.company!==company||!Array.isArray(result.rows))throw Error();
                setFilteredPassports(result.rows.map(receiptPassport));
                setPassportSearchMessage(result.rows.length?'':'No passports match this search.');
            }).catch(()=>{if(searchSequence.current===sequence)setPassportSearchMessage('Passport search is unavailable. Try again.');});
            return;
        }
        const filtered = passports.filter(p=>p.country===selectedCountry).map(receiptPassport).filter(p =>
            (p.name && p.name.toLowerCase().includes(term)) ||
            (p.passport_no && p.passport_no.toLowerCase().includes(term)) ||
            (p.unique_id && String(p.unique_id).toLowerCase().includes(term)) ||
            (p.staff && p.staff.toLowerCase().includes(term))
        );
        setFilteredPassports(filtered);
        if(!filtered.length)setPassportSearchMessage('No passports match this search.');
    };

    const selectPassport = (passport: PassportRecord) => {
        searchSequence.current++;
        setSelectedPassportInfo(passport);
        setClientSearchTerm(`${passport.name} (ID: ${passport.unique_id || 'N/A'})`);
        setShowDropdown(false);
        setPassportSearchMessage('');
        setReceiptFile(null);
        setFormData(prev => ({ ...prev, paymentPurpose: "Visa Payment", grossAmount: "", chargeAmount: "", note: "" }));
    };

    const generateVoucherNo = async () => {
        const { data: lastReceipt,error } = await supabase.from('money_receipts').select('voucher_no').order('id', { ascending: false }).limit(1).maybeSingle();
        if(error)throw Error('The next voucher could not be verified. Retry after refreshing.');
        let nextId = 1001;
        if (lastReceipt && lastReceipt.voucher_no) {
            const parts = lastReceipt.voucher_no.split('-');
            if (parts.length === 2 && !isNaN(parseInt(parts[1]))) nextId = parseInt(parts[1]) + 1;
        }
        return `MR-${nextId}`;
    };

    const completePendingSubmission=()=>{
        onPendingSubmission(null);
        onSuccess();
        onClose();
    };

    const saveAgencyReceipt=async(pending:Extract<PendingReceiptSubmission,{kind:'agency'}>)=>{
        if(!workspace?.submitReceipt||workspace.company!==pending.company)throw Error('Receipt agency could not be verified.');
        const result=await workspace.submitReceipt(pending.input,pending.requestId);
        if(!receiptCreationAcknowledged(result,company,pending.input.id)){
            throw Error('Receipt status could not be confirmed. Review the same submission before creating another receipt.');
        }
    };

    const recoverSubmission=async()=>{
        if(!pendingSubmission||submissionBusy.current)return;
        submissionBusy.current=true;setLoading(true);
        try{
            if(pendingSubmission.kind==='agency'){
                await saveAgencyReceipt(pendingSubmission);
            }else{
                const draft=pendingSubmission.draft;
                if(workspace||draft.country!==selectedCountry)throw Error('Receipt scope could not be verified.');
                const {data,error}=await supabase.from('money_receipts')
                    .select('voucher_no,passport_id,country,date,method,purpose,amount,gross_amount,charge_amount,transaction_id,note,attachment_url')
                    .eq('voucher_no',draft.voucher_no).eq('passport_id',draft.passport_id).eq('country',draft.country).maybeSingle();
                if(error||!data||!matchesSavedLegacyReceipt(data,draft)){
                    throw Error('The original submission is still unconfirmed. Check the original voucher with the agency Admin before starting another receipt.');
                }
            }
            alert('The original receipt was confirmed. Review its current status in the receipt list.');
            completePendingSubmission();
        }catch(error){alert(error instanceof Error?error.message:'Receipt confirmation is unavailable.');}
        finally{submissionBusy.current=false;setLoading(false);}
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if(submissionBusy.current||pendingSubmission||(posting&&pendingRequest))return;
        if (!selectedPassportInfo) return;
        if (!balance.valid || finalDue === null) return alert('প্যাকেজ মূল্য ও জমার তথ্য যাচাই করা যায়নি। তথ্য ঠিক না হওয়া পর্যন্ত নতুন রসিদের আবেদন করা যাবে না।');
        if (isolatedVisaReceipt && formData.paymentPurpose !== 'Visa Payment') return alert(feeReview);

        if(!posting && formData.date === todayDate && isLedgerClosed) {
            alert("Today's ledger is closed! You cannot process new receipts until the Admin rejects the closure.");
            return;
        }

        if (!payment) return alert("Enter a positive net amount and a non-negative fee, with up to two decimal places.");
        const {gross:grossAmount,charge:chargeAmount,net:netAmount}=payment;

        if (netAmount > finalDue) {
            alert('This amount exceeds the current payment limit. Refresh the passport before submitting.');
            return;
        }

        if (!paymentIsCash && !formData.transactionId.trim()) {
            return alert("Transaction ID or Slip Number is required for Bank/Online payments.");
        }

        if(posting){
            if(!selectedAccountId||!postingAccounts.some(account=>account.id===selectedAccountId&&account.active))return alert('সক্রিয় অ্যাকাউন্ট নির্বাচন করুন।');
        }
        submissionBusy.current=true;
        setLoading(true);
        try {
            if(posting){
                const payload=JSON.stringify({passportId:selectedPassportInfo.id,date:formData.date,gross:grossAmount,charge:chargeAmount,purpose:formData.paymentPurpose,reference:formData.transactionId.trim(),note:formData.note,accountId:selectedAccountId,file:receiptFile?{name:receiptFile.name,size:receiptFile.size,type:receiptFile.type,lastModified:receiptFile.lastModified}:null});
                if(uncertain&&attempt.current?.payload!==payload)throw Error('আগের রিসিপ্টের ফল যাচাই না হওয়া পর্যন্ত তথ্য বদলাবেন না। তালিকা রিফ্রেশ করে মিলিয়ে নিন।');
                if(!attempt.current||attempt.current.payload!==payload)attempt.current={id:crypto.randomUUID(),payload};
                const requestId=attempt.current.id;
                if(uncertain){
                    const check=await fetch(`/api/receipt-accounts/receipts?requestId=${requestId}`,{cache:'no-store'}),checked=await check.json();
                    if(!check.ok)throw Error('আগের রিসিপ্টের ফল যাচাই হয়নি। আবার নতুন রিসিপ্ট করবেন না; তালিকা রিফ্রেশ করে মিলিয়ে নিন।');
                    if(checked.receipt){alert('রিসিপ্ট আগেই কার্যকর হয়েছে।');onSuccess();onClose();return;}
                    // Keep the exact request frozen until an authoritative result is known.
                }
                let attachment:string|null=null;
                if(receiptFile){
                    if(proofRef.current?.requestId===requestId&&proofRef.current.file===receiptFile)attachment=proofRef.current.id;
                    else{const body=new FormData();body.set('company','alislah');body.set('purpose','receipt');body.set('passportId',String(selectedPassportInfo.id));body.set('requestId',requestId);body.set('index','1');body.set('file',receiptFile);
                        const upload=await fetch('/api/receipt-accounts/proofs',{method:'POST',body}),uploaded=await upload.json();
                        if(!upload.ok||typeof uploaded?.proof?.id!=='string')throw Error('পেমেন্ট স্লিপ সংরক্ষণ নিশ্চিত হয়নি। ফাইলটি রেখে আবার চেষ্টা করুন।');
                        attachment=uploaded.proof.id;proofRef.current={requestId,file:receiptFile,id:attachment!};}
                }
                const requestBody=JSON.stringify({company:'alislah',accountId:selectedAccountId,requestId,receipt:{passportId:selectedPassportInfo.id,date:formData.date,gross:grossAmount,charge:chargeAmount,purpose:formData.paymentPurpose,reference:formData.transactionId.trim(),note:formData.note,attachment}});
                if(!pendingKey)throw Error('অ্যাকাউন্টের পরিচয় যাচাই হয়নি। আবার পেজ খুলুন।');
                if(localStorage.getItem(pendingKey))throw Error('আগের রিসিপ্টের ফল যাচাই বাকি। আবার পেজ খুলে যাচাই করুন।');
                localStorage.setItem(pendingKey,requestBody);notifyPending();
                let response:Response;
                try{response=await fetch('/api/receipt-accounts/receipts',{method:'POST',headers:{'Content-Type':'application/json'},body:requestBody});}catch{setUncertain(true);throw Error('রিসিপ্টের ফল নিশ্চিত হয়নি। আগের সংরক্ষণ যাচাই বোতাম দিয়ে মিলিয়ে নিন।');}
                const result=await response.json().catch(()=>null);
                if(!response.ok||!result?.receipt){
                    if(response.status>=400&&response.status<500&&!uncertain)clearPending();else setUncertain(true);
                    throw Error(['INSUFFICIENT_DUE','OVERPAYMENT'].includes(result?.error)?'বর্তমান বকেয়ার চেয়ে বেশি টাকা দেওয়া হয়েছে। তালিকা রিফ্রেশ করুন।':'রিসিপ্ট কার্যকর হওয়া নিশ্চিত হয়নি। একই তথ্য রেখে আবার যাচাই করুন।');
                }
                clearPending();alert('রিসিপ্ট কার্যকর হয়েছে; পাসপোর্ট ও নির্বাচিত অ্যাকাউন্টের হিসাবে একবার যোগ হয়েছে।');onSuccess();onClose();return;
            }
            if(workspace){
                if(!workspace.submitReceipt)throw Error('This receipt workspace is read only.');
                const attachment=receiptFile&&!paymentIsCash?await workspace.upload(receiptFile,'receipt',selectedPassportInfo.id):null;
                const pending={kind:'agency' as const,company,requestId:crypto.randomUUID(),input:{
                    id:selectedPassportInfo.id,date:formData.date,method:formData.paymentMethod,purpose:formData.paymentPurpose,
                    gross:grossAmount,charge:chargeAmount,transaction:formData.transactionId.trim(),note:formData.note,attachment,
                }};
                onPendingSubmission(pending);
                try{await saveAgencyReceipt(pending);}
                catch(error){if(definitiveReceiptFailure(error))onPendingSubmission(null);throw error;}
                alert('Receipt submission confirmed. See its current status in the receipt list.');
                completePendingSubmission();return;
            }

            const {data:fresh,error:passportError}=await supabase.from('passport_list')
                .select('id,country,name,passport_no,amount,paid,due').eq('id',selectedPassportInfo.id)
                .eq('country',selectedCountry).maybeSingle();
            if(passportError||!fresh||!matchesReceiptPassport(fresh,selectedPassportInfo.id,selectedCountry)||
                fresh.passport_no!==selectedPassportInfo.passport_no){
                throw Error('The selected passport could not be verified. Refresh and select it again.');
            }
            const current=derivePassportBalance(fresh);
            if(!current.valid||current.receivable===null||current.receivable<netAmount){
                throw Error('The current payment limit changed or is unavailable. Refresh the passport before submitting.');
            }
            if(!paymentIsCash){
                const {data:duplicate,error:duplicateError}=await supabase.from('money_receipts').select('voucher_no')
                    .eq('transaction_id',formData.transactionId.trim()).limit(1).maybeSingle();
                if(duplicateError)throw Error('The transaction reference could not be checked. Try again.');
                if(duplicate)throw Error('This transaction reference is already recorded. Check the receipt list.');
            }

            let uploadedUrl = null;
            if (receiptFile && formData.paymentMethod !== "Cash") {
                uploadedUrl = await uploadLegacyDocument(receiptFile, {
                    bucket: 'receipts', recordType: 'passport', recordId: selectedPassportInfo.id, purpose: 'receipt'
                });
            }

            const voucherNo = await generateVoucherNo();
            const draft:LegacyReceiptDraft={
                voucher_no: voucherNo,
                date: formData.date,
                passport_id: fresh.id,
                method: formData.paymentMethod,
                purpose: formData.paymentPurpose,
                gross_amount: grossAmount,
                charge_amount: chargeAmount,
                amount: netAmount,
                transaction_id: formData.transactionId.trim(),
                note: formData.note,
                attachment_url: uploadedUrl,
                country: selectedCountry,
            };
            onPendingSubmission({kind:'legacy',draft});
            const {error:rError}=await supabase.from('money_receipts').insert({
                ...draft,passport_name:fresh.name,passport_no:fresh.passport_no,status:'Pending'
            }).abortSignal(AbortSignal.timeout(45000));
            if(rError){
                if(['23505','23514','42501','22023'].includes(rError.code)){
                    onPendingSubmission(null);
                    throw Error(rError.code==='23505'?'The voucher or transaction reference is already in use. Refresh before retrying.':'The receipt was declined. Review the selected record and amount.');
                }
                throw Error('The original submission is unconfirmed. Use the receipt confirmation check before creating another receipt.');
            }
            await logActivity('ADD', 'Money Receipt', `Created Pending Receipt ${voucherNo}. Waiting for Admin Approval.`);

            // 🚀 Admin WhatsApp Message Logic
            try {
                const messageBody = `🔔 *New Payment Alert*\n\nAccount Manager created a new Money Receipt which is pending your approval.\n\n👤 Candidate: ${selectedPassportInfo.name} (PP: ${selectedPassportInfo.passport_no})\n🧾 Voucher: ${voucherNo}\n💵 Net Amount: ${netAmount.toLocaleString()} ৳\n📍 Country: ${selectedCountry}\n\n✅ Please verify and APPROVE from the dashboard.`;

                await sendOfficialNotification({message:messageBody, eventKey:`receipt-pending:${voucherNo}`}, 'report');
            } catch { alert("Receipt saved; WhatsApp notification could not be queued."); }

            alert("Payment recorded successfully! It is now Pending for Admin Approval.");
            completePendingSubmission();
        } catch (err) {
            alert((err instanceof Error ? err.message : 'The receipt could not be confirmed. Verify it before retrying.'));
        } finally {
            submissionBusy.current=false;setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm overflow-y-auto print:hidden">
            <div className="bg-surface-white w-full max-w-5xl rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row my-auto animate-in zoom-in duration-200">

                {/* ================= LEFT SIDE: Form & Entry ================= */}
                <div className="w-full md:w-[60%] flex flex-col max-h-[85vh] overflow-y-auto">
                    <div className={`${PRIMARY_COLOR_CLASS} p-6 text-white flex justify-between items-center sticky top-0 z-10`}>
                        <span className="font-bold uppercase text-xs tracking-[0.2em]">New Money Receipt ({selectedCountry})</span>
                        <button disabled={loading} onClick={onClose} className="md:hidden text-white/70 hover:text-white transition"><X size={20}/></button>
                    </div>

                    {pendingRequest&&<div role="alert" className="p-4 text-sm font-bold text-ink-orange-700">আগের রিসিপ্টের সংরক্ষণ যাচাই প্রয়োজন। নতুন রিসিপ্টের আগে সেটি মিলিয়ে নিন। <button type="button" disabled={loading} onClick={()=>void recoverPending()} className="border rounded p-2 ml-2">আগের সংরক্ষণ যাচাই</button></div>}
                    {pendingSubmission&&<div role="alert" className="p-4 text-sm font-bold text-ink-orange-700">
                        The previous receipt submission needs confirmation.
                        <button type="button" disabled={loading} onClick={()=>void recoverSubmission()} className="border rounded p-2 ml-2">
                            {pendingSubmission.kind==='agency'?'Retry the same submission':'Check the original voucher'}
                        </button>
                    </div>}
                    <form onSubmit={handleSubmit} className="p-6 space-y-5">
                        {uncertain&&<p role="alert" className="text-sm text-ink-orange-700">আগের সংরক্ষণের ফল যাচাই প্রয়োজন। তথ্য অপরিবর্তিত রেখে আবার বোতাম চাপুন।</p>}
                        <fieldset disabled={loading||Boolean(pendingRequest||pendingSubmission)} className="min-w-0 space-y-5 border-0 p-0 m-0">
                        <div className="relative">
                            <label htmlFor="receipt-passport-search" className="text-xs font-black text-ink-slate-600 uppercase mb-2 block flex justify-between">
                                Search Client (ID/Name/Passport/Staff) <span className="text-ink-red-700">*</span>
                            </label>
                            <input id="receipt-passport-search" type="text" value={clientSearchTerm} onChange={handleClientSearch} required placeholder="Type to search..." className="w-full bg-surface-slate-50 border border-line-slate-200 p-4 rounded-xl text-lg font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-teal-500 placeholder:font-medium placeholder:text-slate-300" />
                            {passportSearchMessage&&<p role="status" className="mt-1 text-sm">{passportSearchMessage}</p>}
                            {showDropdown && filteredPassports.length > 0 && (
                                <div className="absolute w-full mt-1 bg-surface-white border rounded-xl shadow-xl z-20 max-h-56 overflow-y-auto">
                                    {filteredPassports.map(p => (
                                        <button type="button" key={p.id} onClick={() => selectPassport(p)} className="w-full p-4 text-left hover:bg-surface-slate-50 cursor-pointer border-b last:border-0 relative">
                                            {p.is_free_medical && <span className="absolute right-4 top-4 text-xs print:text-[9px] bg-surface-green-100 text-ink-green-700 px-2 py-0.5 rounded font-black border border-line-green-200">🎁 FREE GAMCA</span>}
                                            <p className="font-bold text-sm uppercase">{p.name}</p>
                                            <div className="flex justify-between items-end mt-1">
                                                <p className="text-xs print:text-[11px] text-ink-slate-500 font-mono">PP: {p.passport_no}</p>
                                                {p.staff && <p className="text-xs print:text-[11px] font-bold text-ink-blue-700 uppercase bg-surface-blue-50 px-2 py-0.5 rounded mx-2">Staff: {p.staff}</p>}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {selectedPassportInfo && (isEligibleForPaymentPurpose || isolatedVisaReceipt) && (
                            <div className="bg-surface-blue-50/50 p-4 rounded-xl border border-line-blue-100 animate-in fade-in">
                                <label className="text-xs font-black text-ink-blue-700 uppercase mb-2 block flex justify-between">
                                    Payment Purpose <span className="text-ink-red-700">*</span>
                                </label>
                                <select value={formData.paymentPurpose} onChange={(e) => selectPaymentPurpose(e.target.value)} className="w-full bg-surface-white border border-line-blue-200 p-3.5 rounded-xl text-sm font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-blue-500">
                                    <option value="Visa Payment">Visa Payment</option>
                                    <option value="Medical Fee" disabled={isolatedVisaReceipt}>Medical Fee</option>
                                    <option value="Takamol Fee" disabled={isolatedVisaReceipt}>Takamol Fee</option>
                                    <option value="Tasheer, Police Clearance & BMET Fee" disabled={isolatedVisaReceipt}>Tasheer, Police Clearance & BMET Fee</option>
                                </select>

                                {isolatedVisaReceipt && <p className="mt-3 text-xs text-ink-blue-700 leading-relaxed" role="note">{feeReview}</p>}

                                {formData.paymentPurpose !== "Visa Payment" && (
                                    <div className="mt-3 p-3 bg-surface-red-50 border border-line-red-200 rounded-xl flex gap-2 items-start">
                                        <AlertCircle className="text-ink-red-700 shrink-0 mt-0.5" size={14}/>
                                        <p className="text-xs print:text-[10px] font-black text-ink-red-700 leading-relaxed uppercase">
                                            Non-Refundable: Once processed, this fee cannot be refunded under any circumstances.
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                 <label className="text-xs font-black text-ink-slate-600 uppercase mb-2 block">Date <span className="text-ink-red-700">*</span></label>
                                 <input type="date" value={formData.date} onChange={(e) => setFormData({...formData, date: e.target.value})} className="w-full bg-surface-slate-50 border border-line-slate-200 p-4 rounded-xl text-lg font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                            </div>
                            <div>
                                <label className="text-xs font-black text-ink-slate-600 uppercase mb-2 block">Method <span className="text-ink-red-700">*</span></label>
                                <select value={posting?selectedAccountId:formData.paymentMethod} disabled={loading||uncertain} onChange={(e) => posting?setSelectedAccountId(e.target.value):setFormData({...formData, paymentMethod: e.target.value})} className="w-full bg-surface-slate-50 border border-line-slate-200 p-4 rounded-xl text-lg font-black text-ink-slate-800 outline-none focus:ring-2 focus:ring-teal-500">
                                    {posting?postingAccounts.map(account=><option key={account.id} value={account.id}>{accountLabel(account)}</option>):<>
                                    <option>Cash</option>
                                    <option>Dutch Bangla Bank</option>
                                    <option>Islami Bank</option>
                                    <option>BRAC Bank</option>
                                    <option>Sonali Bank</option>
                                    <option>Nagad/Bkash</option></>}
                                </select>
                            </div>
                        </div>

                        {!paymentIsCash && (
                            <div className="space-y-4">
                                <div>
                                    <label className="text-xs font-black text-ink-slate-600 uppercase mb-2 flex items-center gap-1">Transaction ID / Slip No <span className="text-ink-red-700">*</span></label>
                                    <input type="text" required placeholder="e.g. TXN987654321" value={formData.transactionId} onChange={(e) => setFormData({...formData, transactionId: e.target.value})} className="w-full bg-surface-slate-50 border border-line-slate-200 p-3 rounded-xl text-sm font-bold text-ink-slate-800 outline-none focus:ring-2 focus:ring-teal-500" />
                                </div>

                                <div className="bg-surface-blue-50/50 p-4 rounded-xl border border-line-blue-100">
                                    <label className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase tracking-widest mb-2 flex items-center gap-1">
                                        <Paperclip size={12}/> Upload Payment Slip / Screenshot
                                    </label>
                                    <label className={`w-full flex items-center justify-center gap-2 border-2 border-dashed ${receiptFile ? 'border-blue-400 bg-surface-white' : 'border-line-blue-200 hover:bg-surface-white'} p-4 rounded-xl cursor-pointer transition-all`}>
                                        <span className="text-xs font-bold text-ink-blue-700">{receiptFile ? receiptFile.name : workspace?"Select a PDF or image (up to 5 MB)":"Select PDF, JPG or PNG (up to 4 MB)"}</span>
                                        <input type="file" accept={workspace?"application/pdf,image/jpeg,image/png,image/webp":"application/pdf,image/jpeg,image/png"} onChange={(e) => setReceiptFile(e.target.files?.[0] || null)} className="hidden" />
                                    </label>
                                </div>
                            </div>
                        )}

                        <div className="bg-surface-slate-50 p-4 rounded-xl border border-line-slate-200 space-y-3 relative">
                            <div className="grid grid-cols-2 gap-4 items-center">
                                <label className="text-xs font-black text-ink-slate-500 uppercase flex flex-col">
                                    Gross Amount
                                    {isAmountLocked && <span className="text-xs print:text-[9px] text-ink-teal-700 mt-0.5 flex items-center gap-1"><Lock size={10}/> Auto Calculated</span>}
                                </label>
                                <div>
                                    <input
                                        type="number" min="0.01" step="0.01" required placeholder="0.00"
                                        readOnly={isAmountLocked}
                                        value={formData.grossAmount}
                                        onChange={(e) => setFormData({...formData, grossAmount: e.target.value})}
                                        className={`w-full border p-2 rounded-lg text-sm font-black text-ink-slate-900 outline-none text-right transition-all ${isAmountLocked ? 'bg-surface-slate-200 border-line-slate-300 cursor-not-allowed shadow-inner text-ink-slate-500' : 'bg-surface-white border-line-slate-300 focus:border-teal-500 text-ink-teal-700'}`}
                                    />
                                    {selectedPassportInfo && exceedsLimit && (
                                        <p className="text-xs print:text-[10px] text-ink-red-700 font-bold mt-1 text-right">Exceeds the current payment limit.</p>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 items-center">
                                <label className="text-xs font-black text-ink-slate-500 uppercase">Bank/Online Charge</label>
                                <input type="number" min="0" step="0.01" placeholder="0.00" value={formData.chargeAmount} onChange={(e) => setFormData({...formData, chargeAmount: e.target.value})} className="w-full bg-surface-white border border-line-slate-300 p-2 rounded-lg text-sm font-bold text-ink-red-700 outline-none focus:border-teal-500 text-right" />
                            </div>

                            <div className="grid grid-cols-2 gap-4 items-center pt-2 border-t border-line-slate-200">
                                <label className="text-xs font-black text-ink-teal-700 uppercase">Net Amount Received</label>
                                <div className={`w-full border p-2 rounded-lg text-lg font-black text-right transition-colors ${exceedsLimit ? 'bg-surface-red-50 border-line-red-300 text-ink-red-600' : 'bg-surface-teal-50 border-line-teal-200 text-ink-teal-700'}`}>
                                    {payment ? `${payment.net.toLocaleString()} ৳` : '—'}
                                </div>
                            </div>
                        </div>

                        <div>
                            <label className="text-xs font-black text-ink-slate-600 uppercase mb-2 block">Note / Remarks</label>
                            <textarea
                                placeholder="Write a note..."
                                value={formData.note}
                                onChange={(e) => setFormData({...formData, note: e.target.value})}
                                className={`w-full bg-surface-slate-50 border border-line-slate-200 p-3 rounded-xl text-sm font-bold h-16 outline-none focus:ring-2 focus:ring-teal-500 transition-colors ${formData.note.includes('Non-Refundable') ? 'text-ink-red-600' : 'text-ink-slate-700'}`}
                            />
                        </div>

                        {selectedPassportInfo && !balance.valid && <p role="alert" className="text-sm font-bold text-ink-red-700">প্যাকেজ মূল্য ও জমার তথ্য যাচাই প্রয়োজন। নতুন রসিদের আবেদন এখন বন্ধ।</p>}
                        <button disabled={!selectedPassportInfo || !balance.valid || finalDue === null || !payment || exceedsLimit || loading} type="submit" className={`w-full mt-2 ${PRIMARY_COLOR_CLASS} disabled:bg-slate-600 text-white py-4 rounded-xl font-black text-sm uppercase tracking-widest shadow-lg active:scale-[0.98] transition-all flex justify-center items-center gap-2`}>
                            {loading ? <Loader2 className="animate-spin" size={18}/> : <><ShieldCheck size={18}/> {posting?(uncertain?'CHECK SAVED RECEIPT':'SAVE RECEIPT'):'Request Admin Approval'}</>}
                        </button>
                        </fieldset>
                    </form>
                </div>

                {/* ================= RIGHT SIDE: Anti-Corruption Breakdown ================= */}
                <div className="w-full md:w-[40%] bg-slate-900 p-6 md:p-8 flex flex-col relative overflow-hidden">
                    <button disabled={loading} onClick={onClose} className="hidden md:block absolute top-6 right-6 text-ink-slate-400 hover:text-white transition-colors"><X size={24}/></button>
                    <div className="absolute -top-20 -right-20 w-64 h-64 bg-teal-500/10 rounded-full blur-3xl pointer-events-none"></div>

                    <div className="flex items-center gap-2 mb-4 mt-8 md:mt-0">
                        <Calculator className="text-ink-teal-400" size={24}/>
                        <h2 className="text-lg font-black text-white tracking-wider">Calculation Details</h2>
                    </div>

                    {selectedPassportInfo ? (
                        <div className="flex-1 flex flex-col justify-center space-y-4">

                            {formData.paymentPurpose !== "Visa Payment" ? (
                                <div className="bg-teal-900/40 border border-teal-500/30 rounded-2xl p-5 space-y-3 animate-in fade-in">
                                    <p className="text-xs print:text-[10px] font-bold text-ink-teal-400 uppercase tracking-widest border-b border-teal-500/30 pb-2">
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
                                                    <span className="text-ink-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 10,000 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-ink-slate-500">- 0 ৳ (Not Done)</span>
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
                                                    <span className="text-ink-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 7,000 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-ink-slate-500">- 0 ৳ (Not Done)</span>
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
                                                    <span className="text-ink-teal-400 bg-teal-400/10 px-2 py-0.5 rounded">- 1,500 ৳ (Done)</span>
                                                ) : (
                                                    <span className="text-ink-slate-500">- 0 ৳ (Not Done)</span>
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
                                    <p className="text-xs font-bold text-ink-slate-400">Visa Payment Mode Active</p>
                                    <p className="text-xs print:text-[10px] text-ink-slate-500 mt-1">Manual amount entry is enabled.</p>
                                </div>
                            )}

                            <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5 space-y-3 mt-4">
                                <p className="text-xs print:text-[10px] font-bold text-ink-slate-400 uppercase tracking-widest border-b border-slate-700 pb-2">Overall Passport Status</p>
                                <div className="flex justify-between items-center text-slate-300 text-sm">
                                    <span className="font-semibold text-ink-slate-400">Locked Package Price</span>
                                    <span className="font-black text-white">{basePrice?.toLocaleString() ?? '—'} ৳</span>
                                </div>
                                <div className="flex justify-between items-center text-xs font-bold text-ink-teal-400 pt-1">
                                    <span className="flex items-center gap-1"><CheckCircle2 size={12}/> Already Paid</span>
                                    <span>{totalPaid?.toLocaleString() ?? '—'} ৳</span>
                                </div>
                            </div>

                            <div className="bg-red-500/10 border border-red-500/20 p-5 rounded-2xl text-center mt-4">
                                <p className="text-xs print:text-[10px] font-bold text-ink-red-400/80 uppercase tracking-widest mb-1">Recorded Passport Due</p>
                                <h1 className="text-4xl font-black text-ink-red-400 tracking-tighter">
                                    {recordedDue===null?'Unavailable':<>{recordedDue.toLocaleString()} <span className="text-xl font-medium">৳</span></>}
                                </h1>
                            </div>

                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center">
                            <Search size={48} className="text-ink-slate-700 mb-4 opacity-50"/>
                            <p className="text-ink-slate-400 font-bold text-sm">Select a candidate to load auto-calculation logic.</p>
                        </div>
                    )}
                </div>

            </div>
        </div>
    );
}
