'use client';
import {passportDocumentLink} from '@/lib/companies/passport-document';
import {hasCompanyFinance} from '@/lib/companies/catalog';
import {useWorkspaceCompany} from './CompanyRuntime';
import {useEffect,useRef,useState} from 'react';
import PassportListView from '@/components/passports/PassportListView';
import toast from 'react-hot-toast';
import {createSrpOperations,type OperationsProfile} from '@/lib/companies/srp-operations';
import {createMahmudaOperations} from '@/lib/companies/mahmuda-operations';
import {createAymanOperations} from '@/lib/companies/ayman-operations';
import {useMemo} from 'react';
import MahmudaPassportProfileEditor from './MahmudaPassportProfileEditor';
import AymanPassportProfileEditor from './AymanPassportProfileEditor';
type PassportResult={company:import('@/lib/companies/catalog').IsolatedCompanyId;page:number;total:number;rows:Record<string,unknown>[];staff:{name:string;username:string}[];stats:{total:number;currentMonth:number;previousMonth:number}};
export default function ThawabetPassports({profile}:{profile:OperationsProfile}){
 const company=useWorkspaceCompany();
 const workspace=useMemo(()=>company==='srp'?createSrpOperations(profile):company==='mahmuda'?createMahmudaOperations(profile):company==='ayman'?createAymanOperations(profile):undefined,[company,profile]);
 const [categoriesList,setCategoriesList]=useState<Record<string,unknown>[]>([]),[editData,setEditData]=useState<Record<string,unknown>|null>(null),[isModalOpen,setIsModalOpen]=useState(false);
 const [profileEditId,setProfileEditId]=useState<number|null>(null);
 useEffect(()=>{if(workspace)workspace.config().then(v=>setCategoriesList(v.categories)).catch(()=>toast.error('Could not load registration options.'));},[workspace]);
 const reload=()=>setRefresh(n=>n+1);
 const handleOpenScanEdit=async(row:Record<string,unknown>)=>{if(!workspace)return toast('Changes are unavailable.');try{const value=await workspace.read('passport',Number(row.id));setEditData(value.passport);setIsModalOpen(true);}catch(e){toast.error(e instanceof Error?e.message:'Could not load passport.');}};
 const handleOpenEdit=async(row:Record<string,unknown>)=>{if(hasCompanyFinance(company)&&profile.role==='Admin'){setProfileEditId(Number(row.id));return;}await handleOpenScanEdit(row);};

 const [page,setPage]=useState(0),[searchTerm,setSearchTerm]=useState(''),[statusFilter,setStatusFilter]=useState('All'),[selectedStaff,setSelectedStaff]=useState(''),[refresh,setRefresh]=useState(0);
 const [result,setResult]=useState<{key:string;data?:PassportResult;error?:string}>();
 const [isViewModalOpen,setIsViewModalOpen]=useState(false),[loadingScan,setLoadingScan]=useState(false),[selectedScan,setSelectedScan]=useState<string|null>(null);
 const scanRequest=useRef(0);
 const key=JSON.stringify([company,page,searchTerm,statusFilter,selectedStaff,refresh]);
 const data=result?.key===key?result.data:undefined,error=result?.key===key?result.error:undefined;
 useEffect(()=>{
  const controller=new AbortController();const timer=setTimeout(()=>{
   const q=new URLSearchParams({view:'passports',page:String(page),search:searchTerm,status:statusFilter,staff:selectedStaff});
   fetch(`/api/companies/${company}/read-model?${q}`,{signal:controller.signal,cache:'no-store'}).then(async response=>{
    if(!response.ok)throw Error(response.status===401?'Sign in again to view passports.':'Could not load passports. Try again.');
    const value=await response.json();
    if(value.company!==company||value.page!==page||!Array.isArray(value.rows)||!Array.isArray(value.staff)||!Number.isSafeInteger(value.total)||!value.stats||!['total','currentMonth','previousMonth'].every(k=>Number.isSafeInteger(value.stats[k])&&value.stats[k]>=0))throw Error('Could not verify passport data. Try again.');
    if(!controller.signal.aborted)setResult({key,data:value});
   }).catch(e=>{if(!controller.signal.aborted)setResult({key,error:e.message});});
  },200);return()=>{clearTimeout(timer);controller.abort();};
 },[company,key,page,searchTerm,statusFilter,selectedStaff]);
 useEffect(()=>()=>{scanRequest.current++;},[]);
 const handleViewScan=async(id:number)=>{
  const current=++scanRequest.current;setLoadingScan(true);setSelectedScan(null);setIsViewModalOpen(true);
  try{
   if(workspace){const value=await workspace.read('passport',id);if(!value.passport.passport_scan)throw Error('No document is available for this passport.');if(value.passport.id!==id||value.passport.passport_scan!==passportDocumentLink(company,id))throw Error('Could not verify this document.');if(current===scanRequest.current)setSelectedScan(value.passport.passport_scan);return;}
   const response=await fetch(`/api/companies/${company}/read-model?view=passport-document&id=${encodeURIComponent(id)}`,{cache:'no-store'});
   if(!response.ok)throw Error('Could not load this document. Try again.');const value=await response.json();
   if(value.company!==company||String(value.id)!==String(id))throw Error('Could not verify this document.');
   if(!value.scan)throw Error('No document is available for this passport.');
   if(value.scan!==passportDocumentLink(company,id))throw Error('This document link is unavailable.');
   if(current===scanRequest.current)setSelectedScan(value.scan);
  }catch(e){if(current===scanRequest.current){setIsViewModalOpen(false);toast.error(e instanceof Error?e.message:'Could not load document.');}}
  finally{if(current===scanRequest.current)setLoadingScan(false);}
 };
 const PassportProfileEditor=company==='ayman'?AymanPassportProfileEditor:MahmudaPassportProfileEditor;
 return <><PassportListView company={company} {...{page,setPage,searchTerm,setSearchTerm,statusFilter,setStatusFilter,selectedStaff,setSelectedStaff,isViewModalOpen,setIsViewModalOpen,loadingScan,selectedScan,handleViewScan,error}} workspace={workspace} readOnly={!workspace} selectedCountry="Saudi Arabia" {...{categoriesList,editData,setEditData,isModalOpen,setIsModalOpen,handleOpenEdit}} fetchData={reload} fetchStats={()=>{}} loading={!data&&!error} onRetry={()=>setRefresh(n=>n+1)} currentUser={profile} staffList={data?.staff??[]} passports={data?.rows??[]} stats={data?.stats} totalCount={data?.total} />{hasCompanyFinance(company)&&profile.role==='Admin'&&profileEditId!==null&&<PassportProfileEditor key={profileEditId} id={profileEditId} onClose={()=>setProfileEditId(null)} onSaved={()=>{setProfileEditId(null);toast.success('পাসপোর্টের তথ্য সংরক্ষিত হয়েছে।');reload();window.dispatchEvent(new Event(`${company}-records-updated`));}} onEditScan={()=>{const id=profileEditId;setProfileEditId(null);void handleOpenScanEdit({id});}}/>}</>;
}
