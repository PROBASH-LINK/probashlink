'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import PassportListView from '@/components/passports/PassportListView';
import toast from 'react-hot-toast';
import WorkflowView from '@/components/passports/WorkflowView';
import {filterWorkflowRows,workflowPage,type WorkflowRow} from '@/lib/passports/complete-workflow';
import type {useWorkflowPageLogic} from '@/app/management/dashboard/passports/workflow/useWorkflowPageLogic';
import {companies,companyDetails,type CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
import {operationDocumentUrl} from '@/lib/operations/passport-document';
import {verifiedOperationsScan} from '@/lib/passport-reader/upload-client';
import {isUuid} from '@/lib/security/policy';

type Row=WorkflowRow&{id:number;editVersion?:string;passport_scan?:string|null;[key:string]:unknown};
type Snapshot={company:CompanyId;destinationReadOnly?:boolean;operationsRegistrationReady?:boolean;operationsScanReady?:boolean;page:number;total:number;rows:Row[];stats:{total:number;currentMonth:number;previousMonth:number};staff:{id:string|number;name:string;username:string}[];categories:{trade:string;type:string;rate:string}[]};
type Preview={data:Snapshot};
async function decode(response:Response,company:CompanyId){const value=await response.json();if(!response.ok)throw Error(value.error==='RECORD_CHANGED'?'তথ্য বদলেছে। তালিকা রিফ্রেশ করে আবার খুলুন।':value.error==='PASSPORT_ALREADY_EXISTS'?'এই পাসপোর্ট আগে এন্ট্রি হয়েছে।':'পাসপোর্টের কাজ সম্পন্ন হয়নি। আবার চেষ্টা করুন।');if(value.company!==company)throw Error('কোম্পানির তথ্য মেলেনি।');return value;}
const imageData=(file:File)=>new Promise<string>((resolve,reject)=>{if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))return reject(Error('সর্বোচ্চ ৫ MB-এর JPG, PNG বা WebP ছবি দিন।'));const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(Error('ছবি পড়া যায়নি।'));reader.readAsDataURL(file);});
/** Data/access adapter only: renders the original PassportListView and WorkflowView for every tenant. */
type WorkspaceProps={company:CompanyId;profile:ManagementProfile&{authUserId?:string};workflow?:boolean;preview?:Preview};
export default function LegacyPassportWorkspace(props:WorkspaceProps){
 const identity=JSON.stringify([props.company,props.profile.authUserId,props.profile.id,props.profile.username,props.profile.role]);
 return <ScopedPassportWorkspace key={identity} {...props}/>;
}
function ScopedPassportWorkspace({company,profile,workflow=false,preview}:WorkspaceProps){
 const [page,setPage]=useState(0),[searchTerm,setSearchTerm]=useState(''),[statusFilter,setStatusFilter]=useState('All'),[selectedStaff,setSelectedStaff]=useState(''),[issuedFilter,setIssuedFilter]=useState('ALL_PASSPORT'),[revision,setRevision]=useState(0);
 const [result,setResult]=useState<{key:string;data?:Snapshot;error?:string}>(),[editData,setEditData]=useState<Row|null>(null),[isModalOpen,setIsModalOpen]=useState(false),[isViewModalOpen,setIsViewModalOpen]=useState(false),[selectedScan,setSelectedScan]=useState<string|null>(null),[loadingScan,setLoadingScan]=useState(false);
 const reportRef=useRef<HTMLDivElement>(null),[isDownloading,setIsDownloading]=useState(false);
 const key=JSON.stringify([company,workflow,workflow?0:page,searchTerm,statusFilter,selectedStaff,revision]);const data=preview?(preview.data.company===company?preview.data:undefined):(result?.key===key?result.data:undefined),error=result?.key===key?result.error:undefined;
 const refresh=()=>setRevision(n=>n+1);
 const exportScope=useRef(key);useEffect(()=>{exportScope.current=key;return()=>{exportScope.current='';};},[key]);
 const download=async()=>{if(!reportRef.current||!data?.rows.length)return;const scope=key;setIsDownloading(true);try{const {toPng}=await import('html-to-image');const image=await toPng(reportRef.current,{backgroundColor:'#ffffff',pixelRatio:2});if(exportScope.current!==scope){toast.error('তালিকা বদলেছে। আবার ডাউনলোড করুন।');return;}const a=document.createElement('a');a.download=`${company}-workflow.png`;a.href=image;a.click();}catch{toast.error('রিপোর্ট ডাউনলোড হয়নি। আবার চেষ্টা করুন।');}finally{setIsDownloading(false);}};
 useEffect(()=>{if(preview)return;const abort=new AbortController();const timer=setTimeout(()=>{const q=new URLSearchParams({company,view:workflow?'workflow':'list',page:String(workflow?0:page),search:searchTerm,status:statusFilter,staff:selectedStaff});fetch(`/api/operations/passports?${q}`,{cache:'no-store',signal:abort.signal}).then(r=>decode(r,company)).then(value=>{if(!Array.isArray(value.rows)||!Array.isArray(value.staff)||!Array.isArray(value.categories)||!value.stats||!Number.isSafeInteger(value.total)||value.total<0||value.page!==(workflow?0:page)||value.rows.length>(workflow?10000:10)||workflow&&value.rows.length!==value.total)throw Error('সম্পূর্ণ পাসপোর্ট তালিকা যাচাই হয়নি।');if(!abort.signal.aborted)setResult({key,data:value});}).catch(e=>{if(!abort.signal.aborted)setResult({key,error:e.message});});},200);return()=>{clearTimeout(timer);abort.abort();};},[company,key,page,searchTerm,statusFilter,selectedStaff,workflow,preview]);
 const recordRequest=useRef<AbortController|null>(null);
 useEffect(()=>()=>recordRequest.current?.abort(),[]);
 const beginRecordRequest=()=>{recordRequest.current?.abort();const abort=new AbortController();recordRequest.current=abort;return abort;};
 const readRecord=async(id:number,signal:AbortSignal)=>{if(preview){if(preview.data.company!==company)throw Error('Preview company mismatch');const row=preview.data.rows.find(r=>r.id===id);if(!row)throw Error('Preview record missing');return {...row,editVersion:'preview'};}const value=await decode(await fetch(`/api/operations/passports?${new URLSearchParams({company,view:'record',id:String(id)})}`,{cache:'no-store',signal}),company);if(value.passport?.id!==id||!/^[a-f0-9]{32}$/.test(value.passport?.editVersion??''))throw Error('পাসপোর্টের তথ্য যাচাই হয়নি।');return value.passport as Row;};
 const active=!!data&&!preview&&data.destinationReadOnly!==true&&profile.role==='Operations';
 const scanReady=active&&(company==='alislah'||data.operationsScanReady===true);
 const registrationReady=active&&(company==='alislah'||data.operationsRegistrationReady===true);
 const registrationKeys=useRef(new Map<string,string>());
 const workspace=useMemo(()=>({
  company,operationsPassport:true,operationsScanReady:scanReady,
  upload:async(file:File,_kind:'scan',_id?:number,signal?:AbortSignal,reservation?:string)=>{
   if(!scanReady||!signal)throw Error('স্ক্যান আপলোডের অনুমতি পাওয়া যায়নি।');
   signal.throwIfAborted();
   if(company==='alislah')return imageData(file);
   if(!isUuid(reservation))throw Error('স্ক্যান আপলোডের রিকোয়েস্ট যাচাই হয়নি।');
   return verifiedOperationsScan(company,file,reservation,signal);
  },
  save:async(action:string,input:Record<string,unknown>,signal?:AbortSignal)=>{
   if(!signal)throw Error('পাসপোর্টের রিকোয়েস্ট যাচাই হয়নি।');
   signal.throwIfAborted();
   const options={method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store' as const,redirect:'error' as const,signal};
   if(action==='passport-scan'){
    if(!scanReady)throw Error('স্ক্যান পরিবর্তনের অনুমতি পাওয়া যায়নি।');
    const patch=input.patch as {scan?:unknown}|undefined;
    if(company!=='alislah'&&!isUuid(patch?.scan))throw Error('স্ক্যান যাচাই হয়নি।');
    return decode(await fetch('/api/operations/passports',{...options,body:JSON.stringify({company,id:input.id,expected:input.expected,input:{scan:patch?.scan}})}),company);
   }
   if(action!=='passport-create'||!registrationReady)throw Error('রেজিস্ট্রেশনের অনুমতি পাওয়া যায়নি।');
   const staff=data?.staff.find(member=>company==='alislah'?(member.name===input.staff||member.username===input.staff):String(member.id)===input.staff);
   if(!staff)throw Error('নিজ কোম্পানির অনুমোদিত স্টাফ নির্বাচন করুন।');
   const payload={name:input.name,passport_no:input.passport_no,mobile:input.mobile,category:input.category,rateType:input.rateType,date:input.date,medical_fee:input.medical_fee,staffId:String(staff.id)};
   if(company!=='alislah'&&input.scan!=null&&(!scanReady||!isUuid(input.scan)))throw Error('স্ক্যান যাচাই হয়নি।');
   const scanFile=company!=='alislah'&&isUuid(input.scan)?input.scan:undefined;
   const bodyKey=JSON.stringify([payload,scanFile]),keys=registrationKeys.current;
   const requestId=keys.get(bodyKey)??crypto.randomUUID();keys.set(bodyKey,requestId);
   const saved=await decode(await fetch('/api/operations/registration',{...options,body:JSON.stringify({company,requestId,input:payload,confirmed:true,scanFile})}),company);
   if(!Number.isSafeInteger(Number(saved.id))||Number(saved.id)<1||scanFile&&saved.fileId!==scanFile)throw Error('পাসপোর্ট রেজিস্ট্রেশন যাচাই হয়নি।');
   if(company==='alislah'&&typeof input.scan==='string'&&input.scan.startsWith('data:')){
    const record=(await decode(await fetch(`/api/operations/passports?${new URLSearchParams({company,view:'record',id:String(saved.id)})}`,{cache:'no-store',signal}),company)).passport;
    await decode(await fetch('/api/operations/passports',{...options,body:JSON.stringify({company,id:Number(saved.id),expected:record.editVersion,input:{scan:input.scan}})}),company);
   }
   keys.delete(bodyKey);return saved;
  }
 }),[company,data?.staff,registrationReady,scanReady]);
 async function handleViewScan(id:number){const abort=beginRecordRequest();setIsViewModalOpen(true);setLoadingScan(true);setSelectedScan(null);try{const row=await readRecord(id,abort.signal);abort.signal.throwIfAborted();const raw=row.passport_scan;if(typeof raw==='string'&&/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(raw))setSelectedScan(raw);else{const url=operationDocumentUrl(raw,{company,id,field:'passport_scan'});if(!url)throw Error('পাসপোর্ট স্ক্যান পাওয়া যায়নি।');setSelectedScan(url);}}catch{if(!abort.signal.aborted)setSelectedScan(null);}finally{if(!abort.signal.aborted)setLoadingScan(false);}}
 async function handleOpenEdit(row:Row){const abort=beginRecordRequest();try{const record=await readRecord(row.id,abort.signal);abort.signal.throwIfAborted();setEditData(record);setIsModalOpen(true);}catch(e){if(!abort.signal.aborted)setResult({key,error:e instanceof Error?e.message:'পাসপোর্ট খোলা যায়নি।'});}}
 if(workflow){const rows=filterWorkflowRows(data?.rows??[],issuedFilter,searchTerm),snapshot=workflowPage(rows,page);const blocked=()=>{};const model={states:{currentUser:profile,loading:!data&&!error,searchTerm,selectedStaff,staffList:data?.staff??[],issuedFilter,page:snapshot.page,totalCount:snapshot.totalCount,canEdit:false,modalConfig:{isOpen:false,passport:null,editingField:'',currentStatus:''},displayPassports:snapshot.rows,selectedCountry:'Saudi Arabia',isDownloading,reportRef,costModalConfig:{isOpen:false,item:null},jobCost:'',otherCost:'',savingCost:false},setters:{setSearchTerm,setSelectedStaff,setIssuedFilter,setPage,setModalConfig:blocked,setCostModalConfig:blocked,setJobCost:blocked,setOtherCost:blocked},handlers:{fetchWorkflows:refresh,handleUpdateOptimistic:blocked,handleQuickStatusUpdate:blocked,handleDelivered:blocked,handleOpenCostModal:blocked,handleSaveCosting:blocked,handleDownloadPNG:download}} as unknown as ReturnType<typeof useWorkflowPageLogic>;return <WorkflowView brand={company==='alislah'?undefined:{name:companies[company].name.toUpperCase(),license:companies[company].license,logo:companyDetails[company].logo}} model={model} readOnly error={error} onRetry={refresh}/>;}
 return <PassportListView company={company} readOnly={!registrationReady&&!scanReady} registrationAvailable={registrationReady} scanAvailable={!!data&&!data.destinationReadOnly} {...{statusFilter,setStatusFilter,setPage,currentUser:profile,selectedStaff,setSelectedStaff,staffList:data?.staff??[],searchTerm,setSearchTerm,setEditData,setIsModalOpen,stats:data?.stats??{total:0,currentMonth:0,previousMonth:0},passports:data?.rows??[],totalCount:data?.total??0,page,isNewEntry:()=>false,handleViewScan,handleOpenEdit:scanReady?handleOpenEdit:undefined,isModalOpen,fetchData:refresh,fetchStats:()=>{},editData,categoriesList:data?.categories??[],allPassportsForRef:[],selectedCountry:'Saudi Arabia',isViewModalOpen,setIsViewModalOpen:(open:boolean)=>{if(!open){recordRequest.current?.abort();setSelectedScan(null);}setIsViewModalOpen(open);},loadingScan,selectedScan,workspace}} loading={!data&&!error} error={error} onRetry={refresh}/>;
}
