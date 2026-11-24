// ফাইল পাথ: src/app/management/dashboard/settlement/money-return/page.tsx
"use client";
import {legacyDocumentUrl,uploadLegacyDocument} from '@/lib/documents/legacy-client';
import {legacyDocumentMaxBytes,legacyDownloadUrl} from '@/lib/documents/legacy-reference';
import {isPdfDocument} from '@/lib/documents/scan-preview';

import { useState, useEffect, useRef, useId } from "react";
import {useQuery} from '@tanstack/react-query';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import type {CompanyPreviewReader} from '@/lib/companies/preview-reader';
import { supabase } from "@/lib/supabase";
import { Search, Plus, Save, X, Loader2, UploadCloud, Eye, User, Printer, CheckCircle } from "lucide-react";
import toast from "react-hot-toast";
import {useMoneyReturn} from './useMoneyReturn';
import {documentsBeforeMoneyReturnUpload, moneyReturnDocumentLinks, type MoneyReturnCommand} from '@/lib/finance/money-return';
import { useCountry } from "@/context/CountryContext"; // 🚀 ১. গ্লোবাল দেশ ইম্পোর্ট
import {isFinanceCountry} from '@/lib/finance/country-scope';

interface AfterKSAItem {
  id: number;
  passport_id: number | null;
  name: string;
  passport_no: string;
  staff_name: string;
  issue_by: string;
  work_by: string;
  money_back: string;
  iqama_no: string;
  work_update: string;
  doc_url: string;
  created_at: string;
  money_return_revision?: string | number;
}

function afterKsaItem(row:Record<string,unknown>):AfterKSAItem{
  const id=Number(row.id),passportId=row.passport_id==null?null:Number(row.passport_id);
  if(!Number.isSafeInteger(id)||id<1||passportId!==null&&(!Number.isSafeInteger(passportId)||passportId<1))throw Error('INVALID_RETURN_RECORD');
  const text=(key:string)=>row[key]==null?'':String(row[key]);
  return {id,passport_id:passportId,name:text('name'),passport_no:text('passport_no'),staff_name:text('staff_name'),issue_by:text('issue_by'),work_by:text('work_by'),money_back:text('money_back'),iqama_no:text('iqama_no'),work_update:text('work_update'),doc_url:text('doc_url'),created_at:text('created_at'),money_return_revision:typeof row.money_return_revision==='string'||typeof row.money_return_revision==='number'?row.money_return_revision:undefined};
}

const ITEMS_PER_PAGE = 10;

const displayAmount=(value:string)=>{
  const normalized=value.replaceAll(',','').trim();
  return /^-?\d+(?:\.\d+)?$/.test(normalized)&&Number.isFinite(Number(normalized))?`${Number(normalized).toLocaleString()} ৳`:`${value} (যাচাই প্রয়োজন)`;
};



  // Invalid or incomplete reads are visible; they must not appear as a fresh zero balance.
  const readAmount=(value:unknown)=>{
    const text=String(value??'').trim().replaceAll(',','');
    if(text==='')return 0;
    if(!/^-?\d+(?:\.\d+)?$/.test(text)||!Number.isFinite(Number(text)))throw Error('AMOUNT_REQUIRES_REVIEW');
    return Number(text);
  };
  const summarize=(rows:Array<{money_back:unknown;created_at:string}>)=>{
    const recent=Date.now()-30*86400000;
    return rows.reduce((sum,item)=>{const amount=readAmount(item.money_back);if(amount>0){sum.totalAmount+=amount;sum.totalPersons++;if(new Date(item.created_at).getTime()>=recent){sum.last30Amount+=amount;sum.last30Persons++;}}return sum;},{totalAmount:0,totalPersons:0,last30Amount:0,last30Persons:0});
  };

export default function MoneyReturnPage({workspace}:{workspace?:CompanyPreviewReader}={}) {
  const { selectedCountry } = useCountry(); // 🚀 ২. টগলে সিলেক্ট করা দেশ

  const activeCountry=useRef(selectedCountry);
  const searchLoad=useRef(0),fileBusy=useRef(false);
  useEffect(()=>{activeCountry.current=selectedCountry;searchLoad.current++;},[selectedCountry]);
  const [editingRevision,setEditingRevision]=useState(''),[editingCountry,setEditingCountry]=useState('');

  const displayUser=useCachedDisplayUser();
  const currentUser=workspace?{name:displayUser.user?.name||'Master',role:'Admin',id:displayUser.user?.id,username:displayUser.user?.username}:displayUser.user;
  const[page, setPage] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  const[isAddModalOpen, setIsAddModalOpen] = useState(false);
  const[isEditModalOpen, setIsEditModalOpen] = useState(false);
  const[addTab, setAddTab] = useState<"search" | "manual">("search");

  const[importSearch, setImportSearch] = useState("");
  const[importResult, setImportResult] = useState<{id:number;name:string;passport_no:string;staff:string|null}|null>(null);
  const[importLoading, setImportLoading] = useState(false);

  const[manualData, setManualData] = useState({ name: "", passport_no: "" });
  const[manualLoading, setManualLoading] = useState(false);

  const[editingId, setEditingId] = useState<number | null>(null);
  const [editingField, setEditingField] = useState<keyof AfterKSAItem | "">("");
  const [editValue, setEditValue] = useState("");
  const[fieldLabel, setFieldLabel] = useState("");
  const [fieldType, setFieldType] = useState<string>("text");
  const[fieldOptions, setFieldOptions] = useState<string[]>([]);

  const[uploading, setUploading] = useState(false);

  const[previewUrl, setPreviewUrl] = useState<string | null>(null);
  const[printItem, setPrintItem] = useState<AfterKSAItem | null>(null);

  const isAdmin = currentUser?.role === "Admin";
  const isNaz25 = false /* username exceptions removed */;

  const canAdd = !workspace?.readOnly && isFinanceCountry(selectedCountry) && (isAdmin || isNaz25);
  const canEdit = !workspace?.readOnly && isAdmin;

  const columns: {key:keyof AfterKSAItem;label:string;type:string;options?:string[];icon?:typeof User}[] =[
    { key: "work_by", label: "Trade", type: "select", options:["FOOD DELIVERY BIKE", "FOOD DELIVERY CAR", "OTHER WORKS"] },
    { key: "money_back", label: "Amount (BDT)", type: "number" },
    { key: "iqama_no", label: "Settlement By", type: "text", icon: User },
    { key: "work_update", label: "Remarks / Comments", type: "text" },
    { key: "doc_url", label: "Documents", type: "file" },
  ];

  const instance=useId();
  const listQuery=useQuery({queryKey:['money-return',instance,selectedCountry,page,searchTerm,workspace?.company??null,!!workspace],retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    if(workspace){const all=(await workspace.load('after_ksa_list')).filter(row=>row.country===selectedCountry).map(afterKsaItem);const filtered=all.filter(row=>!searchTerm||`${row.name} ${row.passport_no}`.toLowerCase().includes(searchTerm.toLowerCase()));return {rows:filtered.slice(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE),total:filtered.length,summary:summarize(all)};}
    let query=supabase.from('after_ksa_list').select('*',{count:'exact'}).eq('country',selectedCountry);
    if(searchTerm)query=query.or(`name.ilike.%${searchTerm}%,passport_no.ilike.%${searchTerm}%`);
    const {data,count,error}=await query.order('id',{ascending:false}).range(page*ITEMS_PER_PAGE,(page+1)*ITEMS_PER_PAGE-1).abortSignal(signal);
    if(error||!data||count===null||count===undefined)throw Error('LIST_READ_FAILED');return {rows:data.map(afterKsaItem),total:count};
  }});
  const totalsQuery=useQuery({queryKey:['money-return-totals',instance,selectedCountry],enabled:!workspace,retry:false,refetchOnWindowFocus:false,queryFn:async({signal})=>{
    const rows:Array<{money_back:unknown;created_at:string}>=[];let expected:number|undefined;
    for(let offset=0;;offset+=1000){const {data,count,error}=await supabase.from('after_ksa_list').select('money_back,created_at',{count:'exact'}).eq('country',selectedCountry).order('id').range(offset,offset+999).abortSignal(signal);if(error||!data||count==null||count<0||(expected!==undefined&&count!==expected)||count>100000)throw Error('INCOMPLETE_READ');expected=count;rows.push(...data);if(rows.length>=count)break;if(!data.length)throw Error('INCOMPLETE_READ');}
    return summarize(rows);
  }});
  const dataList=listQuery.data?.rows??[],totalCount=listQuery.data?.total??0,loading=listQuery.isFetching;
  const dataCountry=listQuery.isSuccess&&!loading?selectedCountry:'',loadError=listQuery.isError?'Return list পড়া যায়নি। আবার চেষ্টা করুন।':displayUser.error&&!workspace?'ব্যবহারকারীর তথ্য পড়া যায়নি। আবার sign in করুন।':'';
  const totals=workspace?listQuery.data?.summary:totalsQuery.data;
  const kpiCountry=totals&&!(workspace?listQuery.isFetching:totalsQuery.isFetching)?selectedCountry:'';
  const kpiData=totals??{totalAmount:0,totalPersons:0,last30Amount:0,last30Persons:0};
  const kpiError=(workspace?listQuery.isError:totalsQuery.isError)?(totalsQuery.error?.message==='AMOUNT_REQUIRES_REVIEW'?'পুরোনো একটি বা একাধিক Amount সঠিক সংখ্যায় নেই। মোট হিসাব দেখানোর আগে ওই রেকর্ড পর্যালোচনা প্রয়োজন।':'ফেরতের মোট হিসাব নির্ভরযোগ্যভাবে পড়া যায়নি। আবার চেষ্টা করুন।'):'';
  const fetchData=()=>listQuery.refetch(),fetchKPIs=()=>workspace?Promise.resolve():totalsQuery.refetch();
  const operation=useMoneyReturn(String(currentUser?.id??currentUser?.username??currentUser?.name??'unavailable'),async(receipt,request)=>{
    if(activeCountry.current!==request.country)return;
    if(request.action==='update')setIsEditModalOpen(false);
    else{setIsAddModalOpen(false);setImportResult(null);setManualData({name:'',passport_no:''});}
    await Promise.all([fetchData(),fetchKPIs()]);
  },!canEdit);
  const writeBlocked=operation.busy||!!operation.pending||operation.storageBlocked||uploading;
  useEffect(()=>{const afterPrint=()=>setPrintItem(null);window.addEventListener('afterprint',afterPrint);return()=>window.removeEventListener('afterprint',afterPrint);},[]);
  const [formCountry,setFormCountry]=useState(selectedCountry);
  if(formCountry!==selectedCountry){setFormCountry(selectedCountry);setPage(0);setIsEditModalOpen(false);setIsAddModalOpen(false);setImportResult(null);setImportSearch('');setImportLoading(false);setEditingId(null);setEditValue('');setEditingRevision('');setPrintItem(null);}
  useEffect(()=>{if(printItem){const timer=setTimeout(()=>window.print(),500);return()=>clearTimeout(timer);}},[printItem]);

  const handleSearchPassport=async()=>{
    if(activeCountry.current!==selectedCountry||!canAdd||operation.busy||!importSearch)return;
    const sequence=++searchLoad.current,country=selectedCountry;
    setImportLoading(true);setImportResult(null);
    try{
      const {data,error}=await supabase.from('passport_list').select('id,name,passport_no,staff').ilike('passport_no',`%${importSearch}%`).eq('country',country).limit(2);
      if(sequence!==searchLoad.current||country!==activeCountry.current)return;
      if(error)throw error;
      if(data?.length===1)setImportResult(data[0]);
      else toast.error(data?.length?'একাধিক পাসপোর্ট পাওয়া গেছে। সম্পূর্ণ passport number লিখুন।':`Passport not found in ${country}!`);
    }catch{if(sequence===searchLoad.current)toast.error('পাসপোর্ট খোঁজা যায়নি। আবার চেষ্টা করুন।');}
    finally{if(sequence===searchLoad.current)setImportLoading(false);}
  };
  const handleAddToKsaList=async()=>{
    if(activeCountry.current!==selectedCountry||!canAdd||writeBlocked||!importResult)return;
    await operation.submit(selectedCountry,{action:'import',passportId:String(importResult.id)});
  };
  const handleManualAdd=async(e:React.FormEvent)=>{
    e.preventDefault();if(activeCountry.current!==selectedCountry||!canAdd||writeBlocked)return;
    setManualLoading(true);
    try{await operation.submit(selectedCountry,{action:'manual',name:manualData.name.toUpperCase().trim(),passportNo:manualData.passport_no.toUpperCase().trim()});}
    finally{setManualLoading(false);}
  };
  const openEditModal=(item:AfterKSAItem,col:typeof columns[number])=>{
    if(activeCountry.current!==selectedCountry||!canEdit||writeBlocked){toast.error(operation.pending?'আগের অনুরোধের ফল আগে যাচাই করুন।':"You don't have permission to edit now.");return;}
    const revision=String(item.money_return_revision??'');
    if(!/^(?:0|[1-9]\d{0,17})$/.test(revision)){toast.error('রেকর্ডের বর্তমান version পাওয়া যায়নি। তালিকা রিফ্রেশ করুন।');return;}
    setEditingId(item.id);setEditingRevision(revision);setEditingCountry(selectedCountry);setEditingField(col.key);setFieldLabel(col.label);setFieldType(col.type);setFieldOptions(col.options||[]);setEditValue(String(item[col.key as keyof AfterKSAItem]??''));setIsEditModalOpen(true);
  };
  const handleSaveUpdate=async(e?:React.FormEvent|React.MouseEvent)=>{
    e?.preventDefault();
    if(activeCountry.current!==selectedCountry||!canEdit||writeBlocked||!editingId||!editingField||editingCountry!==selectedCountry)return;
    const value=editingField==='money_back'?editValue.trim().replaceAll(',',''):editValue;
    if(editingField==='money_back'&&!/^\d{1,12}(?:\.\d{1,2})?$/.test(value)){toast.error('শূন্য বা তার বেশি সঠিক অঙ্ক লিখুন (সর্বোচ্চ দুই দশমিক)।');return;}
    await operation.submit(editingCountry,{action:'update',recordId:String(editingId),expectedRevision:editingRevision,field:editingField as Extract<MoneyReturnCommand,{action:'update'}>['field'],value});
  };
  const handleFileUpload=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    if(activeCountry.current!==selectedCountry||!canEdit||writeBlocked||fileBusy.current||!event.target.files?.length||!editingId||editingCountry!==selectedCountry)return;
    const files=Array.from(event.target.files),recordId=String(editingId),country=editingCountry,revision=editingRevision;
    event.target.value='';
    if(files.length>4){toast.error('একবারে সর্বোচ্চ চারটি ফাইল নির্বাচন করুন।');return;}
    if(files.some(file=>!['image/jpeg','image/png','application/pdf'].includes(file.type)||file.size>legacyDocumentMaxBytes)){toast.error('প্রতিটি ফাইল PDF/JPEG/PNG এবং সর্বোচ্চ ৪ MB হতে হবে।');return;}
    fileBusy.current=true;setUploading(true);
    try{
      const currentItem=dataList.find(item=>String(item.id)===recordId);
      const currentUrls=documentsBeforeMoneyReturnUpload(currentItem,revision,files.length);
      let failed=0;
      for(const file of files){
        try{currentUrls.push(await uploadLegacyDocument(file,{bucket:'passport_docs',recordType:'money-return',recordId,purpose:'document'}));}catch{failed++;}
      }
      if(failed){toast.error(`${failed}টি ফাইল upload হয়নি। Document list সংরক্ষণ করা হয়নি; সফল upload মুছে ফেলা হয়নি।`);return;}
      if(country!==activeCountry.current){toast.error('দেশ পরিবর্তিত হয়েছে। Upload হয়েছে, কিন্তু document list সংরক্ষণ করা হয়নি।');return;}
      await operation.submit(country,{action:'update',recordId,expectedRevision:revision,field:'doc_url',value:JSON.stringify(currentUrls)});
    }catch{toast.error('Document list সংরক্ষণ নিশ্চিত হয়নি। আবার চেষ্টা করার আগে তথ্য যাচাই করুন।');}
    finally{fileBusy.current=false;setUploading(false);}
  };

  if (!currentUser) return null;
  const downloadUrl=legacyDownloadUrl(previewUrl);


  return (
    <div className="w-full flex flex-col min-h-screen bg-surface-f8fafc pb-20 font-sans text-ink-slate-800">
      <div className="print:hidden">
        <div className="mx-auto max-w-[1400px] px-4 py-3">{operation.recovery}</div>
          <div className="bg-surface-white shadow-sm border-b sticky top-0 z-30 px-4 py-4 mb-6">
            <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
              <div>
                {/* 🚀 ৮. হেডারে দেশ শো করানো হলো */}
                <h2 className="text-xl md:text-2xl font-black tracking-tight text-ink-slate-900 flex items-center gap-2">
                    <span className="text-ink-emerald-700 text-2xl">💸</span> Client Refund Tracker <span className="text-ink-blue-700 text-lg">({selectedCountry})</span>
                </h2>
                <p className="text-xs text-ink-slate-500 font-bold mt-1 uppercase tracking-widest">Manage Settlements & Money Returns</p>
              </div>
              <div className="flex w-full md:w-auto gap-3">
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-slate-600" size={16} />
                  <input type="text" value={searchTerm} onChange={(e) => {setSearchTerm(e.target.value);setPage(0);}} placeholder="Search Passport/Name..." className="w-full pl-10 pr-4 py-2.5 bg-surface-slate-50 border border-line-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-medium" />
                </div>
                {canAdd && (
                    <button disabled={writeBlocked} onClick={() => { setIsAddModalOpen(true); setAddTab("search"); setImportResult(null); }} className="flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md transition active:scale-95 whitespace-nowrap">
                    <Plus size={18} /> <span>Add Client</span>
                    </button>
                )}
              </div>
            </div>
          </div>

          {kpiError?<div role="alert" className="max-w-[1400px] mx-auto px-4 py-4"><p>{kpiError}</p><button onClick={()=>{void fetchData();void fetchKPIs();}}>হিসাব আবার পড়ুন</button></div>:kpiCountry!==selectedCountry?<p role="status" className="px-4 py-4">মোট হিসাব যাচাই হচ্ছে…</p>:<div className="max-w-[1400px] mx-auto w-full px-4 mb-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-gradient-to-br from-action-emerald-500 to-action-teal-600 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-surface-white opacity-10 rounded-full -mr-10 -mt-10"></div>
                  <p className="font-bold text-emerald-100 uppercase text-xs tracking-widest mb-1">Total Refunded ({selectedCountry})</p>
                  <h3 className="text-4xl font-black">{kpiData.totalAmount.toLocaleString()} BDT</h3>
                  <div className="mt-4 bg-black/20 w-max px-4 py-1.5 rounded-full flex items-center gap-2">
                      <User size={14} /> <span className="text-sm font-bold">{kpiData.totalPersons} Clients Processed</span>
                  </div>
              </div>
              <div className="bg-gradient-to-br from-action-blue-500 to-action-indigo-600 p-6 rounded-3xl shadow-lg text-white relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-32 h-32 bg-surface-white opacity-10 rounded-full -mr-10 -mt-10"></div>
                  <p className="font-bold text-blue-100 uppercase text-xs tracking-widest mb-1">Last 30 Days Refunded</p>
                  <h3 className="text-4xl font-black">{kpiData.last30Amount.toLocaleString()} BDT</h3>
                  <div className="mt-4 bg-black/20 w-max px-4 py-1.5 rounded-full flex items-center gap-2">
                      <User size={14} /> <span className="text-sm font-bold">{kpiData.last30Persons} Clients Processed</span>
                  </div>
              </div>
          </div>}

          <div className="max-w-[1400px] mx-auto w-full px-4">
            {loadError?<div role="alert"><p>{loadError}</p><button onClick={()=>void fetchData()}>তালিকা আবার পড়ুন</button></div>:loading||dataCountry!==selectedCountry ? (
               <div className="flex flex-col items-center justify-center h-64 text-ink-slate-600"><Loader2 className="animate-spin mb-2" size={32} /></div>
            ) : (
              <>
                <div className="hidden md:block bg-surface-white rounded-2xl shadow-sm border border-line-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm whitespace-nowrap">
                      <thead className="bg-surface-slate-50 text-ink-slate-500 font-bold border-b border-line-slate-200 uppercase text-xs print:text-[10px] tracking-widest">
                        <tr>
                          <th className="px-5 py-4 w-10 text-center">SL</th>
                          <th className="px-5 py-4 min-w-[200px]">Client Details</th>
                          <th className="px-5 py-4 text-center">Status & Date</th>
                          {columns.map((col) => <th key={col.key} className={`px-5 py-4 ${col.key === 'money_back' ? 'text-right' : 'text-center'}`}>{col.label}</th>)}
                          <th className="px-5 py-4 text-center">Voucher</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line-slate-100">
                        {dataList.length === 0 ? (
                            <tr><td colSpan={8} className="text-center py-10 text-ink-slate-600">No records found for {selectedCountry}.</td></tr>
                        ) : dataList.map((item, index) => {
                          const amt = parseFloat(item.money_back?.replace(/,/g, '') || "0");
                          const isRefunded = amt > 0;

                          return (
                          <tr key={item.id} className="hover:bg-surface-slate-50 transition duration-150">
                            <td className="px-5 py-4 text-center text-ink-slate-600 font-mono text-xs">{(page * ITEMS_PER_PAGE) + index + 1}</td>
                            <td className="px-5 py-4">
                              <div className="flex flex-col">
                                <span className="font-black text-ink-slate-800 text-sm uppercase">{item.name}</span>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className="bg-surface-slate-100 text-ink-slate-600 px-2 py-0.5 rounded text-xs print:text-[10px] font-mono font-bold tracking-wider">{item.passport_no}</span>
                                    <span className="text-xs print:text-[10px] text-ink-slate-600 font-bold uppercase">| {item.staff_name}</span>
                                </div>
                              </div>
                            </td>

                            <td className="px-5 py-4 text-center">
                                <div className="flex flex-col items-center gap-1.5">
                                    <span className={`px-3 py-1 text-xs print:text-[9px] font-black rounded-full uppercase tracking-wider ${isRefunded ? 'bg-surface-emerald-100 text-ink-emerald-700 border border-line-emerald-200' : 'bg-surface-red-50 text-ink-red-600 border border-line-red-100'}`}>
                                        {isRefunded ? '✓ Refunded' : 'Pending Refund'}
                                    </span>
                                    {item.issue_by && <span className="text-xs print:text-[9px] text-ink-slate-600 font-bold">{item.issue_by}</span>}
                                </div>
                            </td>

                            {columns.map((col) => {
                               const val = item[col.key as keyof AfterKSAItem] as string;
                               let btnClass = "bg-surface-white text-ink-slate-600 border-line-slate-200 hover:border-emerald-400";

                               if (col.key === 'money_back') btnClass = val ? "bg-surface-emerald-50 border-line-emerald-200 text-ink-emerald-700 font-black text-base" : "bg-surface-white";
                               if (col.key === 'doc_url') btnClass = val ? "bg-surface-blue-50 border-line-blue-200" : "bg-surface-slate-50 border-dashed border-line-slate-300";

                               if (col.key === 'doc_url') {
                                   const {urls,invalid}=moneyReturnDocumentLinks(val);
                                   return (
                                      <td key={col.key} className="px-2 py-3 text-center">
                                          <div className={`w-full py-2 px-2 rounded-xl text-xs print:text-[11px] font-bold tracking-wide border max-w-[140px] mx-auto flex flex-col items-center justify-center gap-1 ${btnClass}`}>
                                              {invalid&&<span role="status">Document link যাচাই প্রয়োজন</span>}
                                              {urls.length > 0 ? (
                                                  urls.map((u: string, i: number) => (
                                                      <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-xs print:text-[10px] text-ink-blue-700 font-bold hover:text-white hover:bg-action-blue-500 bg-surface-blue-100 px-3 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                          <Eye size={14}/> View {i+1}
                                                      </button>
                                                  ))
                                              ) : <span className="text-ink-gray-600 mb-1"><UploadCloud size={18}/></span>}
                                              {canEdit && (
                                                  <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditModal(item, col); }} className="text-xs print:text-[10px] text-ink-slate-500 hover:text-ink-blue-600 mt-1 underline">
                                                      {urls.length > 0 ? "+ Add/Edit" : "Upload File"}
                                                  </button>
                                              )}
                                          </div>
                                      </td>
                                   )
                               }

                               return (
                                <td key={col.key} className={`px-2 py-3 ${col.key === 'money_back' ? 'text-right' : 'text-center'}`}>
                                  {canEdit ? (
                                      <button disabled={writeBlocked} onClick={() => openEditModal(item, col)} className={`w-full py-2.5 px-3 rounded-xl text-xs print:text-[11px] font-bold tracking-wide transition-all border truncate max-w-[160px] shadow-sm ${btnClass}`}>
                                        {val ? (col.key === 'money_back' ? displayAmount(val) : val) : <span className="text-ink-gray-600">---</span>}
                                      </button>
                                  ) : (
                                      <div className={`w-full py-2.5 px-3 rounded-xl text-xs print:text-[11px] font-bold border truncate max-w-[160px] mx-auto flex items-center ${col.key === 'money_back' ? 'justify-end' : 'justify-center'} cursor-not-allowed opacity-80 ${btnClass}`}>
                                        {val ? (col.key === 'money_back' ? displayAmount(val) : val) : <span className="text-ink-gray-600">---</span>}
                                      </div>
                                  )}
                                </td>
                               );
                            })}

                            <td className="px-5 py-4 text-center">
                                <button
                                    onClick={() => setPrintItem(item)}
                                    disabled={!isRefunded}
                                    className={`p-2.5 rounded-xl transition shadow-sm ${isRefunded ? 'bg-surface-indigo-50 text-ink-indigo-600 hover:bg-action-indigo-600 hover:text-white' : 'bg-surface-gray-100 text-ink-gray-600 cursor-not-allowed'}`}
                                >
                                    <Printer size={18} />
                                </button>
                            </td>

                          </tr>
                        )})}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* MOBILE CARD VIEW */}
                <div className="md:hidden flex flex-col gap-4 mt-2">
                    {dataList.length === 0 ? (
                        <div className="text-center py-10 bg-surface-white rounded-2xl border text-ink-slate-600">No records found for {selectedCountry}.</div>
                    ) : dataList.map((item) => {
                        const amt = parseFloat(item.money_back?.replace(/,/g, '') || "0");
                        const isRefunded = amt > 0;

                        return (
                        <div key={item.id} className="bg-surface-white rounded-2xl p-5 shadow-sm border border-line-slate-200 relative overflow-hidden">
                            <div className={`absolute top-0 left-0 w-1.5 h-full ${isRefunded ? 'bg-emerald-500' : 'bg-red-400'}`}></div>

                            <div className="flex justify-between items-start border-b border-line-slate-100 pb-3 mb-3 pl-2">
                                <div>
                                    <h3 className="font-black text-ink-slate-800 text-base uppercase">{item.name}</h3>
                                    <p className="text-ink-slate-500 font-mono text-xs font-bold mt-1 tracking-widest">{item.passport_no}</p>
                                </div>
                                <span className={`px-2.5 py-1 text-xs print:text-[9px] font-black rounded-lg uppercase tracking-wider ${isRefunded ? 'bg-surface-emerald-100 text-ink-emerald-700' : 'bg-surface-red-50 text-ink-red-600'}`}>
                                    {isRefunded ? 'Refunded' : 'Pending'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3 pl-2">
                                {columns.map((col) => {
                                    const val = item[col.key as keyof AfterKSAItem] as string;
                                    let btnClass = "bg-surface-slate-50 text-ink-slate-600 border-line-slate-200";

                                    if (col.key === 'money_back') btnClass = val ? "bg-surface-emerald-50 border-line-emerald-200 text-ink-emerald-700 font-black text-sm" : "bg-surface-slate-50";
                                    if (col.key === 'doc_url') btnClass = val ? "bg-surface-blue-50 border-line-blue-200" : "bg-surface-slate-50 border-dashed border-line-slate-300";

                                    if (col.key === 'doc_url') {
                                        const {urls,invalid}=moneyReturnDocumentLinks(val);
                                        return (
                                            <div key={col.key} className="flex flex-col gap-1">
                                                <label className="text-xs print:text-[9px] text-ink-slate-600 uppercase font-bold tracking-wider">{col.label}</label>
                                                <div className={`py-2 px-3 text-center rounded-xl text-xs print:text-[10px] font-bold border flex flex-col gap-1 ${btnClass}`}>
                                                    {invalid&&<span role="status">Document link যাচাই প্রয়োজন</span>}
                                              {urls.length > 0 ? (
                                                        urls.map((u: string, i: number) => (
                                                            <button key={i} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setPreviewUrl(u); }} className="text-xs print:text-[9px] text-ink-blue-700 font-bold hover:text-white hover:bg-action-blue-500 bg-surface-blue-100 px-2 py-1 rounded w-full flex items-center justify-center gap-1 transition-colors">
                                                                <Eye size={12}/> View {i+1}
                                                            </button>
                                                        ))
                                                    ) : <span className="text-ink-gray-600 flex justify-center"><UploadCloud size={16}/></span>}
                                                    {canEdit && (
                                                        <button onClick={(e) => { e.preventDefault(); e.stopPropagation(); openEditModal(item, col); }} className="text-xs print:text-[9px] text-ink-slate-500 hover:text-ink-blue-600 mt-1 underline">
                                                            {urls.length > 0 ? "Add/Edit" : "Upload"}
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    }

                                    return (
                                    <div key={col.key} className="flex flex-col gap-1">
                                        <label className="text-xs print:text-[9px] text-ink-slate-600 uppercase font-bold tracking-wider">{col.label}</label>
                                        {canEdit ? (
                                            <button disabled={writeBlocked} onClick={() => openEditModal(item, col)} className={`py-2 px-3 text-center rounded-xl text-xs font-bold truncate transition-colors border hover:border-emerald-400 ${btnClass}`}>
                                                {val ? (col.key === 'money_back' ? displayAmount(val) : val) : <span className="text-ink-gray-600">---</span>}
                                            </button>
                                        ) : (
                                            <div className={`py-2 px-3 text-center rounded-xl text-xs font-bold truncate border flex items-center justify-center opacity-80 cursor-not-allowed ${btnClass}`}>
                                                {val ? (col.key === 'money_back' ? displayAmount(val) : val) : <span className="text-ink-gray-600">---</span>}
                                            </div>
                                        )}
                                    </div>
                                )})}
                            </div>

                            <div className="mt-4 pt-3 border-t border-line-slate-100 pl-2">
                                <button
                                    onClick={() => setPrintItem(item)}
                                    disabled={!isRefunded}
                                    className={`w-full py-3 rounded-xl font-bold flex items-center justify-center gap-2 text-sm transition shadow-sm ${isRefunded ? 'bg-action-indigo-600 text-white hover:bg-indigo-700' : 'bg-surface-gray-100 text-ink-gray-400 cursor-not-allowed'}`}
                                >
                                    <Printer size={18} /> Print Voucher
                                </button>
                            </div>
                        </div>
                    )})}
                </div>

                <div className="flex justify-between items-center mt-6">
                    <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="bg-surface-white border border-line-slate-300 text-ink-slate-600 px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm disabled:opacity-50">Previous</button>
                    <span className="text-xs font-black text-ink-slate-600 uppercase tracking-widest">Page {page + 1}</span>
                    <button disabled={(page + 1) * ITEMS_PER_PAGE >= totalCount} onClick={() => setPage(p => p + 1)} className="bg-slate-800 text-white px-8 py-2.5 rounded-xl text-sm font-bold shadow-md disabled:opacity-50 hover:bg-black transition">Next</button>
                </div>
              </>
            )}
          </div>

          {/* EDIT MODAL */}
          {isEditModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-sm animate-in fade-in">
              <div className="bg-surface-white w-full max-w-sm rounded-[2rem] shadow-2xl overflow-hidden">
                <div className="bg-action-emerald-600 px-6 py-5 text-white flex justify-between items-center">
                  <div><p className="text-xs print:text-[9px] opacity-80 uppercase font-bold tracking-widest">Updating Field</p><h3 className="font-bold text-lg">{fieldLabel}</h3></div>
                  <button disabled={operation.busy||uploading} onClick={() => setIsEditModalOpen(false)} className="bg-white/20 w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/30 transition">✕</button>
                </div>

                <div className="p-6 bg-surface-slate-50">
                  {fieldType==='number'&&<p className="mb-3 text-sm">এটি ফেরতের হিসাব সংরক্ষণ করবে। কোনো ব্যাংক বা MFS থেকে টাকা পাঠাবে না।</p>}
                  {operation.busy&&<p role="status">সংরক্ষণের ফল যাচাই হচ্ছে…</p>}
                  {operation.pending&&operation.recovery}
                  {fieldType === 'select' ? (
                    <div className="space-y-2">
                        {fieldOptions.map((opt) => (
                            <button key={opt} onClick={() => setEditValue(opt)} className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase border transition-all flex justify-between items-center ${editValue === opt ? 'bg-action-emerald-600 text-white border-emerald-600 shadow-md' : 'bg-surface-white text-ink-slate-600 border-line-slate-200 hover:border-line-emerald-300'}`}>
                                {opt} {editValue === opt && <CheckCircle size={16}/>}
                            </button>
                        ))}
                        <button disabled={writeBlocked} onClick={(e) => handleSaveUpdate(e)} className="w-full mt-6 bg-slate-800 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2 shadow-lg"><Save size={18} /> Save Update</button>
                    </div>
                  ) : fieldType === 'file' ? (
                    <div className="space-y-4">
                        <div className="flex flex-col items-center justify-center border-2 border-dashed border-line-slate-300 hover:border-emerald-500 transition-colors rounded-2xl p-8 bg-surface-white relative">
                            {uploading ? (
                                <div className="flex flex-col items-center gap-3 text-ink-slate-500">
                                    <Loader2 className="animate-spin text-ink-emerald-700" size={32} />
                                    <span className="text-sm font-bold animate-pulse">Uploading files... please wait</span>
                                </div>
                            ) : (
                                <>
                                    <UploadCloud size={40} className="text-ink-slate-600 mb-3" />
                                    <p className="text-sm font-bold text-ink-slate-600 mb-1">Select PDF or Images</p>
                                    <p className="text-xs print:text-[10px] text-ink-slate-600 mb-4 text-center">You can select up to 4 files at once.</p>
                                    <input type="file" multiple accept="image/jpeg, image/png, image/jpg, application/pdf" disabled={writeBlocked} onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                                    <button className="bg-surface-emerald-100 text-ink-emerald-700 px-4 py-2 rounded-lg text-xs font-bold pointer-events-none">Browse Files</button>
                                </>
                            )}
                        </div>
                    </div>
                  ) : (
                    <>
                     <input disabled={writeBlocked} min={fieldType==='number'?"0":undefined} step={fieldType==='number'?"0.01":undefined} type={fieldType === 'number' ? "number" : "text"} placeholder={`Enter ${fieldLabel}`} value={editValue} onChange={(e) => setEditValue(e.target.value)} className="w-full p-4 text-lg font-bold border border-line-slate-300 rounded-xl focus:border-emerald-500 outline-none text-center bg-surface-white shadow-sm" autoFocus />
                     <button disabled={writeBlocked} onClick={(e) => handleSaveUpdate(e)} className="w-full mt-6 bg-slate-800 text-white py-3.5 rounded-xl font-bold text-sm uppercase tracking-widest active:scale-95 transition-transform flex items-center justify-center gap-2 shadow-lg"><Save size={18} /> Save Update</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ADD / IMPORT MODAL */}
          {isAddModalOpen && canAdd && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in">
              <div className="bg-surface-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
                 <div className="px-6 py-5 border-b flex justify-between items-center bg-surface-slate-50">
                    <h3 className="font-bold text-lg text-ink-slate-800 flex items-center gap-2"><span className="text-ink-emerald-700">💸</span> Add to Return List ({selectedCountry})</h3>
                    <button disabled={operation.busy} onClick={() => setIsAddModalOpen(false)} className="text-ink-slate-600 hover:text-ink-red-500 transition"><X size={20}/></button>
                 </div>
                 <div className="flex border-b">
                    <button onClick={() => setAddTab("search")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "search" ? "text-ink-emerald-600 border-b-2 border-emerald-600 bg-surface-emerald-50/50" : "text-ink-slate-600 hover:bg-surface-slate-50"}`}>Search DB</button>
                    <button onClick={() => setAddTab("manual")} className={`flex-1 py-3 text-sm font-bold transition ${addTab === "manual" ? "text-ink-emerald-600 border-b-2 border-emerald-600 bg-surface-emerald-50/50" : "text-ink-slate-600 hover:bg-surface-slate-50"}`}>Manual Add</button>
                 </div>
                 <div className="p-6">
                    {operation.pending&&operation.recovery}
                    {addTab === "search" ? (
                        <div className="space-y-4">
                            <div className="relative">
                                <input type="text" placeholder="Passport No..." value={importSearch} onChange={(e) => setImportSearch(e.target.value.toUpperCase())} className="w-full border-2 p-3.5 rounded-xl uppercase font-mono outline-none focus:border-emerald-500 transition shadow-sm"/>
                                <button onClick={handleSearchPassport} className="absolute right-2 top-2 bg-surface-emerald-100 text-ink-emerald-700 p-2.5 rounded-lg hover:bg-surface-emerald-200 transition">{importLoading ? <Loader2 className="animate-spin" size={18}/> : <Search size={18}/>}</button>
                            </div>
                            {importResult && <div className="bg-surface-blue-50 p-4 rounded-xl text-sm font-bold border border-line-blue-200 text-ink-blue-800 flex items-center gap-2"><CheckCircle size={16}/> {importResult.name} ({importResult.passport_no})</div>}
                            <button disabled={!importResult||writeBlocked} onClick={handleAddToKsaList} className="w-full bg-action-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest disabled:opacity-50 transition shadow-lg mt-2">Import & Add</button>
                        </div>
                    ) : (
                        <form onSubmit={handleManualAdd} className="space-y-4">
                            <input required type="text" value={manualData.name} onChange={(e) => setManualData({...manualData, name: e.target.value})} placeholder="Client Name" className="w-full border-2 p-3.5 rounded-xl uppercase outline-none focus:border-emerald-500 shadow-sm"/>
                            <input required type="text" value={manualData.passport_no} onChange={(e) => setManualData({...manualData, passport_no: e.target.value.toUpperCase()})} placeholder="Passport Number" className="w-full border-2 p-3.5 rounded-xl uppercase font-mono outline-none focus:border-emerald-500 shadow-sm"/>
                            <button disabled={manualLoading||writeBlocked} type="submit" className="w-full bg-slate-800 text-white py-3.5 rounded-xl font-bold uppercase tracking-widest flex justify-center items-center gap-2 hover:bg-black transition shadow-lg mt-2">
                                {manualLoading ? <Loader2 className="animate-spin" size={18}/> : <Save size={18}/>} Save Manual Entry
                            </button>
                        </form>
                    )}
                 </div>
              </div>
            </div>
          )}

          {/* PREVIEW MODAL */}
          {previewUrl && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4" onClick={() => setPreviewUrl(null)}>
                <div className="relative w-full max-w-4xl h-[85vh] flex items-center justify-center flex-col" onClick={e => e.stopPropagation()}>
                    <button onClick={() => setPreviewUrl(null)} className="absolute -top-10 right-0 text-white hover:text-ink-red-500 font-bold flex items-center gap-2 transition">
                        <X size={24}/> Close Preview
                    </button>
                    {isPdfDocument(previewUrl) ? (
                        <iframe title="Money Return document" src={legacyDocumentUrl(previewUrl)} referrerPolicy="no-referrer" className="w-full min-h-0 flex-1 rounded-2xl bg-surface-white shadow-2xl" />
                    ) : (
                        // The signed-in browser supplies the document gateway's session cookie.
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={legacyDocumentUrl(previewUrl)} alt="Document Preview" referrerPolicy="no-referrer" className="max-w-full min-h-0 object-contain rounded-2xl shadow-2xl" />
                    )}
                    {downloadUrl&&<div className="mt-3 flex shrink-0 gap-3 text-sm font-bold text-white underline">
                      <a href={legacyDocumentUrl(previewUrl)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">প্রিন্টের জন্য খুলুন / Open to print</a>
                      <a href={downloadUrl} download referrerPolicy="no-referrer">ডাউনলোড / Download</a>
                    </div>}
                </div>
            </div>
          )}
      </div>

      {/* PRINT VIEW */}
      <div className="hidden print:flex justify-center items-center bg-surface-white w-full min-h-screen">
          <div className="w-[800px] border-[10px] border-double border-line-indigo-50 rounded-3xl overflow-hidden relative shadow-2xl">
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 text-slate-100 font-black text-9xl uppercase -rotate-45 pointer-events-none whitespace-nowrap z-0 opacity-40">
                  REFUNDED
              </div>
              <div className="bg-gradient-to-r from-indigo-700 via-action-blue-600 to-indigo-700 text-white p-10 text-center relative z-10">
                  <h1 className="text-4xl font-black tracking-widest uppercase drop-shadow-md">{workspace?.name??'Al Islah International'}</h1>
                  <p className="text-indigo-100 tracking-widest mt-2 font-bold text-sm bg-black/20 inline-block px-4 py-1 rounded-full">OFFICIAL REFUND VOUCHER ({selectedCountry})</p>
              </div>
              <div className="p-12 relative z-10 bg-surface-white/90">
                  <div className="flex justify-between items-end border-b-2 border-line-slate-200 pb-6 mb-8">
                      <div>
                          <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-1">Voucher Number</p>
                          <p className="text-2xl font-black font-mono text-ink-indigo-600">RV-{printItem?.id || "0000"}</p>
                      </div>
                      <div className="text-right">
                          <p className="text-xs print:text-[10px] font-black text-ink-slate-600 uppercase tracking-widest mb-1">Date & Time of Refund</p>
                          <p className="text-sm font-bold text-ink-slate-800 bg-surface-slate-100 px-3 py-1 rounded-md">{printItem?.issue_by || new Date().toLocaleDateString('en-GB', {timeZone:'Asia/Dhaka'})}</p>
                      </div>
                  </div>
                  <div className="grid grid-cols-2 gap-y-8 mb-10">
                      <div>
                          <span className="font-bold text-ink-slate-600 uppercase text-xs print:text-[10px] tracking-widest block mb-1">Client Name</span>
                          <span className="font-black text-xl uppercase text-ink-slate-800">{printItem?.name}</span>
                      </div>
                      <div>
                          <span className="font-bold text-ink-slate-600 uppercase text-xs print:text-[10px] tracking-widest block mb-1">Passport Number</span>
                          <span className="font-black text-xl font-mono text-ink-slate-800">{printItem?.passport_no}</span>
                      </div>
                      <div>
                          <span className="font-bold text-ink-slate-600 uppercase text-xs print:text-[10px] tracking-widest block mb-1">Trade Category</span>
                          <span className="font-bold text-ink-slate-700">{printItem?.work_by || "N/A"}</span>
                      </div>
                      <div>
                          <span className="font-bold text-ink-slate-600 uppercase text-xs print:text-[10px] tracking-widest block mb-1">Payment Processed By</span>
                          <span className="font-bold uppercase text-ink-slate-700">{printItem?.iqama_no || "N/A"}</span>
                      </div>
                      <div className="col-span-2 bg-surface-slate-50 p-4 rounded-xl border border-line-slate-200">
                          <span className="font-bold text-ink-slate-600 uppercase text-xs print:text-[10px] tracking-widest block mb-1">Remarks / Note</span>
                          <span className="font-medium text-ink-slate-700 italic">{printItem?.work_update || "No additional remarks added for this transaction."}</span>
                      </div>
                  </div>
                  <div className="bg-gradient-to-r from-surface-emerald-50 to-surface-teal-50 border-2 border-line-emerald-200 rounded-2xl p-8 text-center mb-16 shadow-inner">
                      <p className="text-xs print:text-[11px] font-black text-ink-emerald-600 uppercase tracking-widest mb-2">Total Amount Refunded</p>
                      <h2 className="text-5xl font-black text-ink-emerald-700 drop-shadow-sm">{Number(printItem?.money_back?.replace(/,/g, '') || 0).toLocaleString()} <span className="text-2xl text-ink-emerald-600/70">BDT</span></h2>
                  </div>
                  <div className="flex justify-between items-end pt-10 px-4">
                      <div className="text-center w-56">
                          <div className="border-t-2 border-line-slate-300 pt-3 font-black text-xs uppercase tracking-widest text-ink-slate-600">Client Signature</div>
                          <p className="text-xs print:text-[9px] font-bold text-ink-slate-600 mt-1 uppercase">I have received the amount</p>
                      </div>
                      <div className="text-center w-56">
                          <div className="border-t-2 border-slate-800 pt-3 font-black text-xs uppercase tracking-widest text-ink-slate-800">Authorized Signature</div>
                          <p className="text-xs print:text-[10px] font-bold text-ink-slate-500 mt-1 uppercase">{printItem?.iqama_no}</p>
                      </div>
                  </div>
              </div>
          </div>
      </div>

    </div>
  );
}
