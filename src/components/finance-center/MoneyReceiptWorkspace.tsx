"use client";
import type {ReceiptAccountsSnapshot} from '@/lib/receipt-accounts/model';
import {receiptAttachmentUrl} from '@/lib/documents/receipt-attachment';
import {hasCompanyFinance,isIsolatedCompanyId,type IsolatedCompanyId,type CompanyId} from '@/lib/companies/catalog';

import { useRef, useState, useId, useDeferredValue } from "react";
import {useQuery} from '@tanstack/react-query';
import { supabase } from "@/lib/supabase";
import PrintReceipt,{type ReceiptBrand} from "@/app/management/dashboard/money-receipt/PrintReceipt";
import NewReceiptModal from "@/app/management/dashboard/money-receipt/NewReceiptModal";
import { canOpenManagementPath } from "@/lib/security/management-access";
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import {ReadFailure} from '@/lib/dashboard/read-json';
import {matchesReceipt, receiptSearchFilter, receiptSearchTerm, receiptStatus, type PendingReceiptSubmission, type ReceiptStatusFilter} from '@/lib/finance/receipt-workflow';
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
    case 'RECEIPT_NOT_PENDING':
      return 'এই রসিদটি এখন অপেক্ষমাণ নেই। সর্বশেষ অবস্থা তালিকায় দেখুন।';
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
function ReceiptStatus({value}: {value: unknown}) {
  const status = receiptStatus(value);
  const [label, color] = {
    Approved: ['APPROVED', 'bg-surface-green-100 text-ink-green-700'],
    Pending: ['PENDING', 'bg-surface-orange-100 text-ink-orange-700'],
    Rejected: ['REJECTED', 'bg-surface-red-100 text-ink-red-700'],
    Reversed: ['REVERSED · হিসাব প্রত্যাহৃত', 'bg-surface-red-100 text-ink-red-700'],
    legacy: ['LEGACY · NO STATUS', 'bg-surface-slate-100 text-ink-slate-700'],
    unknown: ['STATUS UNAVAILABLE', 'bg-surface-slate-100 text-ink-slate-700'],
  }[status];
  return <span className={`w-fit rounded px-1.5 py-0.5 text-xs font-black ${color}`}>{label}</span>;
}
export type ReceiptWorkspaceAdapter={company:IsolatedCompanyId;name:string;brand:ReceiptBrand;load:()=>Promise<Record<string,unknown>[]>;readOnly:boolean;profile?:OperationsProfile;operations?:OperationsAdapter};
type ReceiptProps={company:'alislah';workspace?:never}|{company:IsolatedCompanyId;workspace:ReceiptWorkspaceAdapter};
export default function MoneyReceiptWorkspace({company,workspace}:ReceiptProps){
  const {selectedCountry:contextCountry} = useCountry();
  const valid=company==='alislah'?workspace===undefined:isIsolatedCompanyId(company)&&workspace?.company===company&&(!workspace.operations||workspace.operations.company===company);
  if(!valid)return <p role="alert">রসিদের এজেন্সি যাচাই করা যায়নি।</p>;
  const selectedCountry=hasCompanyFinance(workspace?.operations?.company)?'Saudi Arabia':contextCountry;
  return <ReceiptRecords key={`${company}:${selectedCountry}:${workspace?.profile?.username ?? ''}`}
    company={company} workspace={workspace} selectedCountry={selectedCountry}/>;
}
function ReceiptRecords({company,workspace,selectedCountry}:{company:CompanyId;workspace?:ReceiptWorkspaceAdapter;selectedCountry:string}) {
  const readOnly=Boolean(workspace&&(workspace.readOnly||!workspace.operations||!workspace.profile));
  const instance=useId();
  const profileQuery=useQuery({queryKey:['receipt-management-profile',instance],enabled:!workspace,retry:false,
    queryFn:({signal})=>loadVerifiedProfile('management',{workspace:true,signal})});
  const userRole=workspace?.profile?.role??profileQuery.data?.role??'';
  const isAuthorized=!!workspace||profileQuery.isSuccess&&canOpenManagementPath(userRole,'/management/dashboard/money-receipt');
  const accountQuery=useQuery({queryKey:['receipt-account-setup',instance,!!workspace],enabled:!workspace&&isAuthorized,retry:false,queryFn:async({signal}):Promise<ReceiptAccountsSnapshot>=>{const response=await fetch('/api/receipt-accounts?company=alislah',{cache:'no-store',signal}),data=await response.json();if(!response.ok||data.company!=='alislah'||typeof data.enabled!=='boolean'||!Array.isArray(data.accounts))throw Error();return data;}});
  const accountSetup=accountQuery.data??null,accountPosting=Boolean(!workspace&&accountSetup?.enabled);
  const accountSetupError=accountQuery.isError?'অ্যাকাউন্ট সেটআপ যাচাই হয়নি। নতুন রিসিপ্টের আগে আবার লোড করুন।':'';
  const loadAccountSetup=()=>accountQuery.refetch();
  const actionBusy=useRef(false);
  const approvalKeys=useRef(new Map<number,string>());
  const [savingAction,setSavingAction]=useState(false);
  const [page, setPage] = useState(0);


  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingSubmission,setPendingSubmission]=useState<PendingReceiptSubmission|null>(null);
  const [printReceipt, setPrintReceipt] = useState<ReceiptRecord|null>(null);

  const [listSearchTerm, setListSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<ReceiptStatusFilter>('all');
  const [history, setHistory] = useState<{id:number;passportNo:string}|null>(null);
  const term=receiptSearchTerm(useDeferredValue(listSearchTerm));
  const pageFilter=!!workspace?.operations&&(statusFilter!=='all'||history!==null);
  const todayDate = new Date().toISOString().split('T')[0];

  const ledgerQuery=useQuery({queryKey:['receipt-ledger',instance,selectedCountry,todayDate,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized&&!accountPosting,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{if(workspace)return workspace.operations?(await workspace.operations.config()).ledgerClosed:false;const {data,error}=await supabase.from('daily_settlements').select('status').eq('settlement_date',todayDate).eq('country',selectedCountry).abortSignal(signal).maybeSingle();if(error)throw error;return data?.status==='Pending'||data?.status==='Approved';}});
  const isLedgerClosed=accountPosting?false:ledgerQuery.data!==false;
  const ledgerError=ledgerQuery.isError?'আজকের ledger যাচাই করা যায়নি। নতুন রসিদ তৈরির আগে আবার চেষ্টা করুন।':'';
  const checkLedgerStatus=()=>ledgerQuery.refetch();
  const passportQuery=useQuery({queryKey:['receipt-passport-options',instance,selectedCountry,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized,retry:false,refetchOnWindowFocus:false,queryFn:async({signal}):Promise<OperationRecord[]>=>{if(workspace)return workspace.operations?(await workspace.operations.read('passport-search')).rows:[];const {data,error}=await supabase.from('passport_list').select('id,name,passport_no,unique_id,amount,paid,due,country,staff,referred_by,referral_discount_applied,is_free_medical').eq('country',selectedCountry).abortSignal(signal);if(error)throw error;return data??[];}});
  const passports=passportQuery.data??[],passportOptionsError=passportQuery.isError?'পাসপোর্টের তালিকা লোড করা যায়নি। নতুন রসিদ তৈরির আগে আবার চেষ্টা করুন।':'';
  const fetchPassportSearchList=()=>passportQuery.refetch();
  const receiptQuery=useQuery({queryKey:['money-receipts',instance,selectedCountry,page,term,statusFilter,history,!!workspace,workspace?.operations?.company??null],enabled:isAuthorized,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    const passportId=history?.id??null;
    if(workspace?.operations){
      const data=await workspace.operations.read('receipts',undefined,receiptSearchTerm(history?.passportNo||term),page);
      if(data.company!==company||(data.page!==undefined&&data.page!==page)||!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)||data.total<0)throw Error('RECEIPTS_UNAVAILABLE');
      return {rows:receiptRows(company,data.rows).filter(row=>matchesReceipt(row,passportId,statusFilter)),count:data.total};
    }
    if(workspace){
      const search=term.toLowerCase(),rows=receiptRows(company,await workspace.load());
      const filtered=rows.filter(row=>matchesReceipt(row,passportId,statusFilter)&&
        (!search||[row.voucher_no,row.passport_name,row.passport_no,row.transaction_id].some(value=>String(value??'').toLowerCase().includes(search))));
      return {rows:filtered.slice(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE),count:filtered.length};
    }
    let query=supabase.from('money_receipts').select('*',{count:'exact'}).eq('country',selectedCountry);
    if(passportId!==null) query=query.eq('passport_id',passportId);
    if(statusFilter==='legacy') query=query.or('status.is.null,status.eq.""');
    else if(statusFilter!=='all') query=query.eq('status',statusFilter);
    if(term)query=query.or(receiptSearchFilter(term));
    const {data,count,error}=await query.order('id',{ascending:false}).range(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE-1).abortSignal(signal);
    if(error||!data||count==null)throw Error('RECEIPTS_UNAVAILABLE');return {rows:receiptRows(company,data),count};
  }});
  const receipts=receiptQuery.data?.rows??[],totalCount=receiptQuery.data?.count??0,loading=receiptQuery.isFetching,companyError=receiptQuery.isError?'Could not load receipts. Please retry.':'';
  const fetchReceiptData=()=>receiptQuery.refetch();
  const openHistory=(receipt:ReceiptRecord)=>{
    if(receipt.passport_id===null)return;
    setHistory({id:receipt.passport_id,passportNo:receipt.passport_no});
    setListSearchTerm('');setStatusFilter('all');setPage(0);
  };

  const getStaffName = (passportId: number|null) => {
    const found = passports.find(p => p.id === passportId);
    return typeof found?.staff==='string'?found.staff:'';
  };

  const decideReceipt = async (receipt: ReceiptRecord, decision:'approve'|'reject') => {
    if(readOnly||!isAuthorized||accountPosting||actionBusy.current||userRole!=='Admin'||receipt.status!=='Pending')return;
    if(!window.confirm(`${decision==='approve'?'Approve':'Reject'} pending receipt ${receipt.voucher_no}?`))return;
    actionBusy.current=true;setSavingAction(true);
    try {
      if(workspace?.operations) {
        await saveCompanyReceiptDecision(workspace.operations,receipt,decision);
      } else {
        const headers=new Headers();
        if(decision==='approve'){
          const key=approvalKeys.current.get(receipt.id)??crypto.randomUUID();
          approvalKeys.current.set(receipt.id,key);
          headers.set('Idempotency-Key',key);
        }
        const response=await fetch(`/api/finance/receipts/${receipt.id}/${decision}`,{
          method:'POST',headers,signal:AbortSignal.timeout(45000),
        });
        const result=await response.json().catch(()=>null);
        if(!response.ok||result?.success!==true)throw Error(approvalErrorMessage(result?.error));
        if(decision==='reject'&&(String(result.id)!==String(receipt.id)||result.status!=='Rejected'))throw Error('Rejection was not confirmed. Refresh the receipt list.');
        if(decision==='reject'&&result.activityRecorded===false)alert('রসিদ বাতিল হয়েছে। আলাদা activity log লেখা নিশ্চিত হয়নি।');
      }
      await Promise.all([fetchReceiptData(),decision==='approve'?fetchPassportSearchList():null]);
    } catch (error) {
      await fetchReceiptData();
      alert(error instanceof Error && error.name!=='TimeoutError' ? error.message : 'রসিদের সিদ্ধান্ত নিশ্চিত হয়নি। বর্তমান অবস্থা দেখে আবার চেষ্টা করুন।');
    } finally {
      actionBusy.current=false;setSavingAction(false);
    }
  };

  if (!isAuthorized) {
    if(profileQuery.isPending)return <p role="status" className="p-6">Verifying receipt access…</p>;
    const denied=profileQuery.isSuccess||profileQuery.error instanceof ReadFailure&&[401,403].includes(profileQuery.error.status);
    return <div role="alert" className="p-6">
      <p>{denied?'Your account cannot view receipts in this workspace.':'Receipt access could not be verified.'}</p>
      {!denied&&<button type="button" onClick={()=>void profileQuery.refetch()}>Try again</button>}
    </div>;
  }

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
                <div className="flex w-full flex-wrap md:w-auto gap-2">
                    <input
                        type="text"
                        aria-label="Search receipts"
                        placeholder="Voucher, applicant or passport"
                        maxLength={80}
                        value={listSearchTerm}
                        disabled={history!==null}
                        className="flex-1 md:w-64 bg-surface-slate-100 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-teal-500 transition-all outline-none font-medium"
                        onChange={(e) => {setListSearchTerm(e.target.value); setPage(0);}}
                    />
                    <select aria-label="Receipt status" value={statusFilter} className="rounded-xl border border-line-slate-200 bg-surface-white px-3 py-2 text-sm"
                        onChange={event=>{setStatusFilter(event.target.value as ReceiptStatusFilter);setPage(0);}}>
                        <option value="all">All statuses</option>
                        <option value="Pending">Pending</option>
                        <option value="Approved">Approved</option>
                        <option value="Rejected">Rejected</option>
                        <option value="Reversed">Reversed · হিসাব প্রত্যাহৃত</option>
                        <option value="legacy">Legacy status</option>
                    </select>

                    {isLedgerClosed&&!pendingSubmission ? (
                        <div className="bg-surface-red-50 text-ink-red-700 border border-line-red-200 px-5 py-2 rounded-xl text-sm font-bold shadow-sm flex items-center gap-2 cursor-not-allowed">
                            🔒 Ledger Closed
                        </div>
                    ) : (
                        <button
                            disabled={readOnly||savingAction||Boolean(workspace&&!workspace.operations?.submitReceipt)||(!pendingSubmission&&!workspace&&(!accountSetup||Boolean(accountSetupError)))} onClick={() => setIsModalOpen(true)}
                            className={`${PRIMARY_COLOR_CLASS} text-white px-5 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 active:scale-95 transition-all`}
                        >
                            {pendingSubmission?'Review receipt submission':'+ New Receipt'}
                        </button>
                    )}
                </div>
            </div>
        </div>
      </div>

      {/* Main Content Area */}
      {accountSetupError&&<div role="alert" className="max-w-6xl mx-auto p-4">{accountSetupError} <button onClick={()=>void loadAccountSetup()}>আবার লোড করুন</button></div>}
      <div className="max-w-6xl mx-auto px-4 mt-6 print:hidden">
        {history&&<p className="mb-3 flex flex-wrap items-center gap-3 text-sm font-medium">
          Payment receipt history · Passport record #{history.id}
          <button type="button" className="underline" onClick={()=>{setHistory(null);setPage(0);}}>Back to all receipts</button>
        </p>}
        {pageFilter&&<p className="mb-3 text-sm text-ink-slate-600">Filters apply to the current page of agency results.</p>}
        {(ledgerError||passportOptionsError)&&<div role="alert" className="mb-4 rounded-xl border border-line-orange-200 bg-surface-orange-50 p-4 text-sm text-ink-orange-700"><p>{ledgerError||passportOptionsError}</p><p className="mt-1 text-xs">{userRole==='Admin'&&!readOnly?'তালিকায় থাকা অপেক্ষমাণ রসিদ এখানে যাচাই ও অনুমোদন করতে পারবেন।':'নিচে রসিদের তালিকা দেখতে পারবেন।'}</p><button type="button" className="mt-2 font-bold underline" onClick={()=>{void Promise.all([checkLedgerStatus(),fetchPassportSearchList()]);}}>আবার যাচাই করুন</button></div>}
        {hasCompanyFinance(workspace?.operations?.company)&&userRole==='Admin'&&<div className="mb-4 rounded-xl border border-line-slate-200 bg-surface-white p-4 text-sm text-ink-slate-600"><strong className="text-ink-slate-900">Money Receipts অনুমোদন</strong><p className="mt-1">অপেক্ষমাণ রসিদের টাকা ও স্লিপ যাচাই করে এই পেজের <strong>অনুমোদন</strong> বোতাম চাপুন। অনুমোদনের পর সংশ্লিষ্ট পাসপোর্টের আদায় ও বকেয়া হালনাগাদ হবে।</p></div>}
        {companyError ? <div role="alert" className="p-6"><p>{companyError}</p><button type="button" onClick={()=>void fetchReceiptData()}>Try again</button></div> : loading ? (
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
                                <tr><td colSpan={5} className="text-center py-10 text-ink-slate-600 font-bold">{pageFilter?'No matching receipts on this page.':'No matching receipts.'}</td></tr>
                            ) : receipts.map(item => {
                                const staffName = getStaffName(item.passport_id);
                                return (
                                <tr key={item.id} className="hover:bg-surface-slate-50/50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex flex-col gap-1">
                                            <p className={`font-mono font-bold ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            <ReceiptStatus value={item.status}/>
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
                                        {!history&&item.passport_id!==null&&<button type="button" className="mt-1 text-xs underline" onClick={()=>openHistory(item)}>Receipt history</button>}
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
                                            {!accountPosting&&<ReceiptApprovalActions role={userRole} status={item.status} voucherNo={String(item.voucher_no??item.id)} disabled={readOnly||savingAction} onApprove={()=>{void decideReceipt(item,'approve');}} onReject={()=>{void decideReceipt(item,'reject');}}/>}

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
                        <div className="text-center py-10 bg-surface-white rounded-2xl border text-ink-slate-600">{pageFilter?'No matching receipts on this page.':'No matching receipts.'}</div>
                    ) : receipts.map(item => {
                        const staffName = getStaffName(item.passport_id);
                        return (
                            <div key={item.id} className="bg-surface-white p-4 rounded-xl shadow-sm border border-line-slate-200">
                                <div className="flex justify-between items-start mb-2 border-b pb-2">
                                    <div>
                                        <div className="flex gap-2 items-center">
                                            <p className={`font-mono font-black ${TEXT_COLOR_MAIN} text-sm`}>{item.voucher_no}</p>
                                            <ReceiptStatus value={item.status}/>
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
                                        {!accountPosting&&<ReceiptApprovalActions compact role={userRole} status={item.status} voucherNo={String(item.voucher_no??item.id)} disabled={readOnly||savingAction} onApprove={()=>{void decideReceipt(item,'approve');}} onReject={()=>{void decideReceipt(item,'reject');}}/>}
                                        {!history&&item.passport_id!==null&&<button type="button" className="px-2 py-1 text-xs underline" onClick={()=>openHistory(item)}>Receipt history</button>}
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
            pendingSubmission={pendingSubmission}
            onPendingSubmission={setPendingSubmission}
            onClose={() => setIsModalOpen(false)}
            onSuccess={() => { fetchReceiptData(); fetchPassportSearchList(); }}
            selectedCountry={selectedCountry}
        />
      )}

      {printReceipt && <PrintReceipt brand={workspace?.brand} printReceipt={printReceipt} onClose={() => setPrintReceipt(null)} />}
    </div>
  );
}
