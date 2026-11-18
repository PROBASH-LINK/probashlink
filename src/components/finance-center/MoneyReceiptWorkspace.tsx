"use client";
import type {ReceiptAccountsSnapshot} from '@/lib/receipt-accounts/model';
import {receiptAttachmentUrl} from '@/lib/documents/receipt-attachment';
import {hasCompanyFinance,isIsolatedCompanyId,type IsolatedCompanyId,type CompanyId} from '@/lib/companies/catalog';

import { useRef, useState, useEffect, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import PrintReceipt,{type ReceiptBrand} from "@/app/management/dashboard/money-receipt/PrintReceipt";
import NewReceiptModal from "@/app/management/dashboard/money-receipt/NewReceiptModal";
import { logActivity } from "@/lib/activityLogger";
import { canOpenManagementPath } from "@/lib/security/management-access";
import { useCountry } from "@/context/CountryContext";
import { Eye, Printer } from "lucide-react";
import ReceiptApprovalActions from './ReceiptApprovalActions';
import {saveCompanyReceiptDecision} from '@/lib/companies/receipt-approval';

const ITEMS_PER_PAGE = 20;
const PRIMARY_COLOR_CLASS = "bg-emerald-700";
const TEXT_COLOR_MAIN = "text-ink-059669";

function approvalErrorMessage(code: unknown) {
  switch (code) {
    case 'ADMIN_REQUIRED':
      return 'শুধু Admin এই receipt অনুমোদন করতে পারবেন।';
    case 'APP_ORIGIN_NOT_CONFIGURED':
      return 'এই website-এর server configuration সঠিক নয়। Admin-কে preview/site address configuration ঠিক করতে বলুন।';
    case 'INVALID_ORIGIN':
      return 'এই ঠিকানা থেকে অনুমোদন গ্রহণ করা যাচ্ছে না। সঠিক website বা preview ঠিকানা থেকে আবার চেষ্টা করুন।';
    case 'SIGN_IN_REQUIRED':
    case 'INVALID_SESSION':
    case 'ORGANIZATION_REQUIRED':
      return 'আপনার লগইন সেশন যাচাই করা যাচ্ছে না। আবার লগইন করে চেষ্টা করুন।';
    case 'ACCESS_MAPPING_NOT_READY':
      return 'অ্যাকাউন্টের অনুমতি এখন যাচাই করা যাচ্ছে না। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'RESOURCE_ACCESS_DENIED':
    case 'ACCESS_DENIED':
      return 'এই receipt অনুমোদনের জন্য আপনার finance access নেই। Admin access mapping যাচাই করুন।';
    case 'FINANCE_ROLLOUT_NOT_READY':
      return 'হিসাব অনুমোদন service এখনো চালু হয়নি। Finance transaction setup যাচাই করুন।';
    case 'PAYMENT_REQUIRES_REVIEW':
      return 'এই receipt-এর হিসাব বা transaction তথ্য review প্রয়োজন। Balance, country ও amount যাচাই করুন।';
    case 'INVALID_RECEIPT':
      return 'Receipt record সঠিক নয়। আবার তালিকা refresh করে চেষ্টা করুন।';
    case 'IDEMPOTENCY_CONFLICT':
      return 'এই approval request-এর সঙ্গে অন্য একটি receipt যুক্ত আছে। তালিকা refresh করে আবার চেষ্টা করুন।';
    case 'APPROVAL_UNAVAILABLE':
      return 'Receipt অনুমোদন service এখন সাড়া দিচ্ছে না। কিছুক্ষণ পর তালিকা refresh করে আবার চেষ্টা করুন।';
    default:
      return 'অনুমোদন সম্পন্ন হয়নি। Access, হিসাব ও transaction setup যাচাই প্রয়োজন।';
  }
}

import type {OperationRecord,OperationsAdapter,OperationsProfile} from '@/lib/companies/srp-operations';
type ReceiptRecord=OperationRecord&{voucher_no:string;passport_id:number|null;passport_name:string;passport_no:string;date:string;method:string;attachment_url:string|null;amount:number;status:string|null};
function receiptRows(company:CompanyId,rows:Record<string,unknown>[]):ReceiptRecord[]{
 return rows.map(row=>{
  const id=Number(row.id),amount=Number(row.amount??0),passportId=Number(row.passport_id);
  if(!Number.isSafeInteger(id)||id<=0||!Number.isFinite(amount))throw Error('Could not verify receipt data. Please refresh.');
  return {...row,id,passport_id:Number.isSafeInteger(passportId)&&passportId>0?passportId:null,amount,voucher_no:String(row.voucher_no??''),passport_name:String(row.passport_name??''),passport_no:String(row.passport_no??''),date:String(row.date??''),method:String(row.method??''),attachment_url:receiptAttachmentUrl(company,row.attachment_url),status:typeof row.status==='string'?row.status:null};
 });
}
export type ReceiptWorkspaceAdapter={company:IsolatedCompanyId;name:string;brand:ReceiptBrand;load:()=>Promise<Record<string,unknown>[]>;readOnly:boolean;profile?:OperationsProfile;operations?:OperationsAdapter};
type ReceiptProps={company:'alislah';workspace?:never}|{company:IsolatedCompanyId;workspace:ReceiptWorkspaceAdapter};
export default function MoneyReceiptWorkspace({company,workspace}:ReceiptProps){
  const valid=company==='alislah'?workspace===undefined:isIsolatedCompanyId(company)&&workspace?.company===company&&(!workspace.operations||workspace.operations.company===company);
  if(!valid)return <p role="alert">রসিদের কোম্পানি যাচাই করা যায়নি।</p>;
  return <ReceiptRecords key={company} company={company} workspace={workspace}/>;
}
function ReceiptRecords({company,workspace}:{company:CompanyId;workspace?:ReceiptWorkspaceAdapter}) {
  const readOnly=Boolean(workspace&&(workspace.readOnly||!workspace.operations||!workspace.profile));
  const instance=useId();
  const accountQuery=useQuery({queryKey:['receipt-account-setup',instance,!!workspace],enabled:!workspace,retry:false,queryFn:async({signal}):Promise<ReceiptAccountsSnapshot>=>{const response=await fetch('/api/receipt-accounts?company=alislah',{cache:'no-store',signal}),data=await response.json();if(!response.ok||data.company!=='alislah'||typeof data.enabled!=='boolean'||!Array.isArray(data.accounts))throw Error();return data;}});
  const accountSetup=accountQuery.data??null,accountPosting=Boolean(!workspace&&accountSetup?.enabled);
  const accountSetupError=accountQuery.isError?'অ্যাকাউন্ট সেটআপ যাচাই হয়নি। নতুন রিসিপ্টের আগে আবার লোড করুন।':'';
  const loadAccountSetup=()=>accountQuery.refetch();
  const actionBusy=useRef(false);
  const [savingAction,setSavingAction]=useState(false);
  const router = useRouter();
  const { selectedCountry:contextCountry } = useCountry();
  const selectedCountry=hasCompanyFinance(workspace?.operations?.company)?'Saudi Arabia':contextCountry;

  const cached=useCachedDisplayUser(),userRole=workspace?(workspace.profile?.role??''):(cached.user?.role??'');
  const isAuthorized=!!workspace||cached.ready&&!!cached.user&&canOpenManagementPath(userRole,'/management/dashboard/money-receipt');
  const [page, setPage] = useState(0);


  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [printReceipt, setPrintReceipt] = useState<ReceiptRecord|null>(null);

  const [listSearchTerm, setListSearchTerm] = useState("");
  const todayDate = new Date().toISOString().split('T')[0];

  useEffect(()=>{if(workspace||!cached.ready)return;if(!cached.user){router.replace('/management/login');return;}if(!isAuthorized)router.push('/management/dashboard');},[workspace,cached.ready,cached.user,isAuthorized,router]);
  const ledgerQuery=useQuery({queryKey:['receipt-ledger',instance,selectedCountry,todayDate,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized&&!accountPosting,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{if(workspace)return workspace.operations?(await workspace.operations.config()).ledgerClosed:false;const {data,error}=await supabase.from('daily_settlements').select('status').eq('settlement_date',todayDate).eq('country',selectedCountry).abortSignal(signal).maybeSingle();if(error)throw error;return data?.status==='Pending'||data?.status==='Approved';}});
  const isLedgerClosed=accountPosting?false:ledgerQuery.data!==false;
  const ledgerError=ledgerQuery.isError?'আজকের ledger যাচাই করা যায়নি। নতুন রসিদ তৈরির আগে আবার চেষ্টা করুন।':'';
  const checkLedgerStatus=()=>ledgerQuery.refetch();
  const passportQuery=useQuery({queryKey:['receipt-passport-options',instance,selectedCountry,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized,retry:false,refetchOnWindowFocus:false,queryFn:async({signal}):Promise<OperationRecord[]>=>{if(workspace)return workspace.operations?(await workspace.operations.read('passport-search')).rows:[];const {data,error}=await supabase.from('passport_list').select('id,name,passport_no,unique_id,amount,paid,staff,referred_by,referral_discount_applied,is_free_medical').eq('country',selectedCountry).abortSignal(signal);if(error)throw error;return data??[];}});
  const passports=passportQuery.data??[],passportOptionsError=passportQuery.isError?'পাসপোর্টের তালিকা লোড করা যায়নি। নতুন রসিদ তৈরির আগে আবার চেষ্টা করুন।':'';
  const fetchPassportSearchList=()=>passportQuery.refetch();
  const receiptQuery=useQuery({queryKey:['money-receipts',instance,selectedCountry,page,listSearchTerm,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    if(workspace?.operations){const data=await workspace.operations.read('receipts',undefined,listSearchTerm,page);return {rows:receiptRows(company,data.rows),count:data.total};}
    if(workspace){const rows=receiptRows(company,await workspace.load()),term=listSearchTerm.toLowerCase(),filtered=rows.filter(row=>!term||[row.voucher_no,row.passport_name,row.passport_no].some(value=>String(value||'').toLowerCase().includes(term)));return {rows:filtered.slice(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE),count:filtered.length};}
    let query=supabase.from('money_receipts').select('*',{count:'exact'}).eq('country',selectedCountry);
    if(listSearchTerm)query=query.or(`voucher_no.ilike.%${listSearchTerm}%,passport_name.ilike.%${listSearchTerm}%,passport_no.ilike.%${listSearchTerm}%`);
    const {data,count,error}=await query.order('id',{ascending:false}).range(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE-1).abortSignal(signal);
    if(error||!data||count==null)throw Error('RECEIPTS_UNAVAILABLE');return {rows:receiptRows(company,data),count};
  }});
  const receipts=receiptQuery.data?.rows??[],totalCount=receiptQuery.data?.count??0,loading=receiptQuery.isFetching,companyError=receiptQuery.isError?'Could not load receipts. Please retry.':'';
  const fetchReceiptData=()=>receiptQuery.refetch();

  const getStaffName = (passportId: number|null) => {
    const found = passports.find(p => p.id === passportId);
    return typeof found?.staff==='string'?found.staff:'';
  };

  // 🚀 এডমিন এপ্রুভ লজিক
  const handleApproveReceipt = async (receipt: ReceiptRecord) => {
    if(readOnly||actionBusy.current)return;
    if (userRole !== 'Admin') {
      alert('শুধু Admin এই receipt অনুমোদন করতে পারবেন।');
      return;
    }
    if (!window.confirm(`Approve payment for ${receipt.voucher_no}?`)) return;
    if(workspace?.operations){actionBusy.current=true;setSavingAction(true);try{await saveCompanyReceiptDecision(workspace.operations,receipt,'approve');await Promise.all([fetchReceiptData(),fetchPassportSearchList()]);alert('রসিদ অনুমোদিত হয়েছে।');}catch(e){alert(e instanceof Error?e.message:'Approval was not confirmed.');}finally{actionBusy.current=false;setSavingAction(false);}return;}
    try {
      const response = await fetch(`/api/finance/receipts/${receipt.id}/approve`, {
        method: 'POST', headers: {'Idempotency-Key': crypto.randomUUID()},
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(approvalErrorMessage(result?.error));
      await Promise.all([fetchReceiptData(), fetchPassportSearchList()]);
      alert(result.status === 'already_approved' ? 'এই receipt আগে অনুমোদিত হয়েছে।' : 'Payment approved.');
    } catch (error) {
      alert(error instanceof Error ? error.message : 'Approval unavailable.');
    }
  };

  const handleRejectReceipt = async (receipt: ReceiptRecord) => {
    if(readOnly||actionBusy.current)return;
      if (userRole !== 'Admin') return;
      if(!window.confirm(`Are you sure you want to REJECT this pending payment?`)) return;
      if(workspace?.operations){actionBusy.current=true;setSavingAction(true);try{await saveCompanyReceiptDecision(workspace.operations,receipt,'reject');await fetchReceiptData();}catch(e){alert(e instanceof Error?e.message:'Rejection was not confirmed.');}finally{actionBusy.current=false;setSavingAction(false);}return;}
      const { error } = await supabase.from('money_receipts').update({ status: 'Rejected' }).eq('id', receipt.id).select('id').single();
      if (error) { alert('Receipt পরিবর্তন হয়নি। Access ও বর্তমান status যাচাই করে আবার চেষ্টা করুন।'); return; }
      await logActivity('UPDATE', 'Money Receipt', `Admin Rejected Pending Receipt ${receipt.voucher_no}`);
      fetchReceiptData();
  };



  if (!isAuthorized) return <div className="p-10 text-center font-bold text-ink-slate-600">Loading...</div>;

  if(companyError)return <div role="alert" className="p-6"><p>{companyError}</p><button onClick={fetchReceiptData}>Try again</button></div>;
  return (
    <div className="w-full min-h-screen bg-surface-f8fafc text-ink-slate-900 font-sans pb-10">

      {/* Header */}
      <div className="bg-surface-white border-b border-line-slate-200 sticky top-0 z-30 px-4 py-4 print:hidden">
        <div className="max-w-6xl mx-auto flex flex-col gap-4">

            <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                <div>
                    <h1 className={`text-xl md:text-2xl font-black tracking-tight ${TEXT_COLOR_MAIN}`}>Accounts Department <span className="text-ink-slate-800 text-lg">({selectedCountry})</span></h1>
                    <p className="text-xs print:text-[11px] text-ink-slate-500 font-bold uppercase tracking-widest">{workspace?.name??'Al Islah International'}</p>
                </div>
                <div className="flex w-full md:w-auto gap-2">
                    <input
                        type="text"
                        placeholder="Search Receipts..."
                        className="flex-1 md:w-64 bg-surface-slate-100 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 transition-all outline-none font-medium"
                        onChange={(e) => {setListSearchTerm(e.target.value); setPage(0);}}
                    />

                    {isLedgerClosed ? (
                        <div className="bg-surface-red-50 text-ink-red-700 border border-line-red-200 px-5 py-2 rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 cursor-not-allowed">
                            🔒 Ledger Closed
                        </div>
                    ) : (
                        <button
                            disabled={readOnly||savingAction||(!workspace&&(!accountSetup||Boolean(accountSetupError)))} onClick={() => setIsModalOpen(true)}
                            className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                        >
                            + New Receipt
                        </button>
                    )}
                </div>
            </div>
        </div>
      </div>

      {/* Main Content Area */}
      {accountSetupError&&<div role="alert" className="max-w-6xl mx-auto p-4">{accountSetupError} <button onClick={()=>void loadAccountSetup()}>আবার লোড করুন</button></div>}
      <div className="max-w-6xl mx-auto px-4 mt-6 print:hidden">
        {(ledgerError||passportOptionsError)&&<div role="alert" className="mb-4 rounded-xl border border-line-orange-200 bg-surface-orange-50 p-4 text-sm text-ink-orange-700"><p>{ledgerError||passportOptionsError}</p><p className="mt-1 text-xs">{userRole==='Admin'&&!readOnly?'তালিকায় থাকা অপেক্ষমাণ রসিদ এখানে যাচাই ও অনুমোদন করতে পারবেন।':'নিচে রসিদের তালিকা দেখতে পারবেন।'}</p><button type="button" className="mt-2 font-bold underline" onClick={()=>{void Promise.all([checkLedgerStatus(),fetchPassportSearchList()]);}}>আবার যাচাই করুন</button></div>}
        {hasCompanyFinance(workspace?.operations?.company)&&userRole==='Admin'&&<div className="mb-4 rounded-xl border border-line-slate-200 bg-surface-white p-4 text-sm text-ink-slate-600"><strong className="text-ink-slate-900">Money Receipts অনুমোদন</strong><p className="mt-1">অপেক্ষমাণ রসিদের টাকা ও স্লিপ যাচাই করে এই পেজের <strong>অনুমোদন</strong> বোতাম চাপুন। অনুমোদনের পর সংশ্লিষ্ট পাসপোর্টের আদায় ও বকেয়া হালনাগাদ হবে।</p></div>}
        {loading ? (
            <div className="text-center py-20 text-ink-slate-600 animate-pulse font-bold uppercase text-xs tracking-widest">Synchronizing Data...</div>
        ) : (
            <div className="space-y-4">
                {/* Desktop Table View */}
                <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-slate-200 overflow-x-auto">
                    <table className="w-full min-w-[860px] text-left">
                        <thead className="bg-surface-slate-50 border-b border-line-slate-100">
                            <tr>
                                <th className="px-6 py-4 text-xs print:text-[10px] font-black uppercase text-ink-slate-600 tracking-widest">Voucher</th>
                                <th className="px-6 py-4 text-xs print:text-[10px] font-black uppercase text-ink-slate-600 tracking-widest">Client</th>
                                <th className="px-6 py-4 text-xs print:text-[10px] font-black uppercase text-ink-slate-600 tracking-widest">Date/Method</th>
                                <th className="px-6 py-4 text-right text-xs print:text-[10px] font-black uppercase text-ink-slate-600 tracking-widest">Amount</th>
                                <th className="px-6 py-4 text-center text-xs print:text-[10px] font-black uppercase text-ink-slate-600 tracking-widest">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line-slate-50">
                            {receipts.length === 0 ? (
                                <tr><td colSpan={5} className="text-center py-10 text-ink-slate-600 font-bold">No receipts found for {selectedCountry}.</td></tr>
                            ) : receipts.map(item => {
                                const staffName = getStaffName(item.passport_id);
                                return (
                                <tr key={item.id} className="hover:bg-surface-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1">
                                            <p className={`font-mono font-bold ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            {/* Status Badge */}
                                            {(!item.status || item.status === 'Approved') ? (
                                                <span className="w-fit text-xs print:text-[9px] bg-surface-green-100 text-ink-green-700 px-2 py-0.5 rounded font-black border border-line-green-200">✅ APPROVED</span>
                                            ) : item.status === 'Pending' ? (
                                                <span className="w-fit text-xs print:text-[9px] bg-surface-orange-100 text-ink-orange-700 px-2 py-0.5 rounded font-black border border-line-orange-200 animate-pulse">⏳ PENDING</span>
                                            ) : (
                                                <span className="w-fit text-xs print:text-[9px] bg-surface-red-100 text-ink-red-700 px-2 py-0.5 rounded font-black border border-line-red-200">❌ REJECTED</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="font-bold text-ink-slate-800 text-sm uppercase">{item.passport_name}</p>
                                        <div className="flex gap-2 items-center mt-1">
                                            <p className="text-xs print:text-[11px] text-ink-slate-500 font-mono">{item.passport_no}</p>
                                            {staffName && <p className="text-xs print:text-[9px] text-ink-blue-700 bg-surface-blue-50 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">{staffName}</p>}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <p className="text-xs font-bold text-ink-slate-600">{item.date}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase">{item.method}</span>
                                            {item.attachment_url && (
                                                <a href={item.attachment_url} target="_blank" rel="noopener noreferrer" className="text-xs print:text-[9px] font-black text-ink-blue-700 uppercase flex items-center gap-1 hover:underline bg-surface-blue-50 px-1.5 py-0.5 rounded">
                                                    <Eye size={12}/> View Slip
                                                </a>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <span className="text-base font-black text-ink-slate-900">{item.amount.toLocaleString()} ৳</span>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                        <div className="flex justify-center items-center gap-2">

                                            {/* Admin Approval Actions for Pending Receipts */}
                                            {!accountPosting&&<ReceiptApprovalActions role={userRole} status={item.status} voucherNo={String(item.voucher_no??item.id)} disabled={readOnly||savingAction} onApprove={()=>{void handleApproveReceipt(item);}} onReject={()=>{void handleRejectReceipt(item);}}/>}

                                            <button aria-label={`Print receipt ${item.voucher_no}`} onClick={() => setPrintReceipt(item)} className="p-2 text-ink-slate-500 hover:text-ink-slate-800 hover:bg-surface-slate-100 rounded-lg transition-all">
                                                <Printer size={16}/>
                                            </button>
                                            {userRole === 'Admin' && (
                                                null
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )})}
                        </tbody>
                    </table>
                </div>

                {/* Mobile View */}
                <div className="md:hidden space-y-3">
                    {receipts.length === 0 ? (
                        <div className="text-center py-10 bg-surface-white rounded-2xl border text-ink-slate-600">No receipts found.</div>
                    ) : receipts.map(item => {
                        const staffName = getStaffName(item.passport_id);
                        return (
                            <div key={item.id} className="bg-surface-white p-4 rounded-xl shadow-sm border border-line-slate-200">
                                <div className="flex justify-between items-start mb-2 border-b pb-2">
                                    <div>
                                        <div className="flex gap-2 items-center">
                                            <p className={`font-mono font-black ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            {(!item.status || item.status === 'Approved') ? (
                                                <span className="text-xs print:text-[8px] bg-surface-green-100 text-ink-green-700 px-1.5 py-0.5 rounded font-black">✅ APPROVED</span>
                                            ) : item.status === 'Pending' ? (
                                                <span className="text-xs print:text-[8px] bg-surface-orange-100 text-ink-orange-700 px-1.5 py-0.5 rounded font-black">⏳ PENDING</span>
                                            ) : (
                                                <span className="text-xs print:text-[8px] bg-surface-red-100 text-ink-red-700 px-1.5 py-0.5 rounded font-black">❌ REJECTED</span>
                                            )}
                                        </div>
                                        <p className="text-xs text-ink-slate-500 font-bold mt-1">{item.date}</p>
                                    </div>
                                    <span className="text-lg font-black text-ink-slate-900">{item.amount.toLocaleString()} ৳</span>
                                </div>
                                <div>
                                    <p className="font-bold text-ink-slate-800 text-sm uppercase">{item.passport_name}</p>
                                    <div className="flex gap-2 items-center mt-0.5">
                                        <p className="text-xs text-ink-slate-500 font-mono">{item.passport_no}</p>
                                        {staffName && <p className="text-xs print:text-[9px] text-ink-blue-700 bg-surface-blue-50 px-1.5 py-0.5 rounded font-bold uppercase">{staffName}</p>}
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-3 justify-between items-center mt-3 pt-3 border-t">
                                    <div className="flex flex-wrap gap-2">
                                        {!accountPosting&&<ReceiptApprovalActions compact role={userRole} status={item.status} voucherNo={String(item.voucher_no??item.id)} disabled={readOnly||savingAction} onApprove={()=>{void handleApproveReceipt(item);}} onReject={()=>{void handleRejectReceipt(item);}}/>}
                                        <button aria-label={`Print receipt ${item.voucher_no}`} onClick={() => setPrintReceipt(item)} className="px-3 py-1.5 bg-surface-slate-100 rounded-lg text-xs font-bold transition-all flex items-center gap-1">
                                            <Printer size={14}/> Print
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {item.attachment_url && (
                                            <a href={item.attachment_url} target="_blank" rel="noopener noreferrer" className="text-xs print:text-[10px] font-black text-ink-blue-700 uppercase flex items-center gap-1 hover:underline">
                                                <Eye size={12}/> Slip
                                            </a>
                                        )}
                                        <span className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase bg-surface-slate-100 px-2 py-0.5 rounded">{item.method}</span>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>

                {/* Pagination */}
                <div className="flex justify-between items-center bg-surface-white p-4 rounded-xl shadow-sm border border-line-slate-200 mt-4">
                    <button disabled={page === 0} onClick={() => setPage(page - 1)} className="px-4 py-2 bg-surface-slate-100 text-ink-slate-600 hover:bg-surface-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Previous</button>
                    <span className="text-xs font-bold text-ink-slate-500">Page {page + 1} of {Math.ceil(totalCount / ITEMS_PER_PAGE) || 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(page + 1)} className="px-4 py-2 bg-surface-slate-100 text-ink-slate-600 hover:bg-surface-slate-200 rounded-lg text-xs font-bold disabled:opacity-50 transition-all">Next</button>
                </div>
            </div>
        )}
      </div>

      {/* Modals */}
      {!readOnly && isModalOpen && (
        <NewReceiptModal
            company={company}
            workspace={workspace?.operations}
            postingActorId={accountSetup?.actorId}
            postingAccounts={accountPosting?accountSetup!.accounts.filter(account=>account.active):undefined}
            passports={passports}
            isLedgerClosed={isLedgerClosed}
            onClose={() => setIsModalOpen(false)}
            onSuccess={() => { fetchReceiptData(); fetchPassportSearchList(); }}
            selectedCountry={selectedCountry}
        />
      )}

      {printReceipt && <PrintReceipt brand={workspace?.brand} printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}
    </div>
  );
}
