'use client';
import {useEffect,useState} from 'react';
import {useCountry} from '@/context/CountryContext';
import dynamic from 'next/dynamic';
// Fetch verified data while the selected presentation bundle loads.
const AccountsContent=dynamic(()=>import('./AccountsDashboard').then(module=>module.AccountsContent),{loading:()=> <div role="status">Loading workspace…</div>});
import {useAccountsLanguage} from './AccountsPreferences';
import {useAccountsRuntime} from './AccountsRuntime';
import {accountsCanReadReceipts} from './navigation';
import {accountsReceiptIdentity,accountsReceiptPageSize,accountsReceiptRequestKey,loadAccountsReceipts,type AccountsReceiptPage} from './receipt-data';

type Result={key:string;data:AccountsReceiptPage|null;error:string|null};
const errors={
 bn:{search:'অনুসন্ধানে সর্বোচ্চ ৮০টি অক্ষর ব্যবহার করুন।',read:'রসিদের তথ্য যাচাই করা যায়নি। আবার চেষ্টা করুন।'},
 en:{search:'Use at most 80 characters in the search.',read:'Receipt data could not be verified. Please try again.'},
} as const;

export default function AccountsHome({hrHome=false}:{hrHome?:boolean}={}){
 const runtime=useAccountsRuntime(),{selectedCountry}=useCountry(),{language}=useAccountsLanguage();
 const company=runtime?.company??'alislah';
 const country=company==='alislah'?selectedCountry:'Saudi Arabia';
 const identity=runtime?accountsReceiptIdentity(company,runtime.profile,country):'unverified';
 const [filters,setFilters]=useState({identity:'',page:0,query:''});
 const page=filters.identity===identity?filters.page:0,query=filters.identity===identity?filters.query:'';
 const [revision,setRevision]=useState(0),[result,setResult]=useState<Result|null>(null);
 const canReadReceipts=!!runtime&&accountsCanReadReceipts(company,runtime.profile.role);
 const key=accountsReceiptRequestKey(identity,page,query,revision);
 const current=result?.key===key?result:null;
 const actorId=runtime?.profile.id,actorName=runtime?.profile.name,actorUsername=runtime?.profile.username,actorRole=runtime?.profile.role;
 useEffect(()=>{
  if(!canReadReceipts||actorId===undefined||actorName===undefined)return;
  const abort=new AbortController();
  // Search is submitted explicitly. Start reads immediately while hiding old rows and rejecting late replies.
  const signal=AbortSignal.any([abort.signal,AbortSignal.timeout(30000)]);
  void loadAccountsReceipts({company,profile:{id:actorId,name:actorName,username:actorUsername,role:actorRole},country,page,query,signal})
   .then(data=>{if(!abort.signal.aborted)setResult({key,data,error:null});})
   .catch(error=>{if(!abort.signal.aborted)setResult({key,data:null,error:error instanceof Error?error.message:'ACCOUNTS_READ_FAILED'});});
  return()=>abort.abort();
 },[canReadReceipts,actorId,actorName,actorUsername,actorRole,company,country,page,query,key]);
 const onQuery=(value:string)=>setFilters({identity,page:0,query:value});
 const onPage=(value:number)=>{if(Number.isSafeInteger(value)&&value>=0&&value<=100000)setFilters({identity,page:value,query});};
 const data=canReadReceipts?current?.data:null;
 const error=current?.error?(current.error==='ACCOUNTS_SEARCH_INVALID'?errors[language].search:errors[language].read):null;
 return <AccountsContent key={identity} company={company} rows={data?.rows??[]} total={data?.total??null} loading={canReadReceipts&&!current} error={error} onRefresh={()=>setRevision(value=>value+1)} page={page} pageSize={data?.pageSize??accountsReceiptPageSize} onPage={onPage} query={query} onQuery={onQuery} canReadReceipts={canReadReceipts} hrHome={hrHome}/>;
}
