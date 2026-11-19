'use client';
import {useSearchParams,useRouter} from 'next/navigation';
import {LeadInbox,type LeadInboxWorkspace} from '@/components/live-chat/LeadInbox';
import {isReadOnlyPreview} from '@/lib/supabase';
import {saveCompanyLeadAction} from '@/lib/companies/lead-center-client';
import {openCompanyLeadConversation,requireCompanyRead} from '@/lib/companies/chat-inbox';
import {useWorkspaceCompany} from './CompanyRuntime';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';
import {Toaster} from '@/components/theme/ThemedToaster';
export function createCompanyLeadAdapter(company:IsolatedCompanyId,inboxReadOnly=false){
const readOnly=isReadOnlyPreview||inboxReadOnly;
const openLeadConversation=(leadId:number)=>openCompanyLeadConversation(company,leadId,readOnly);
const pendingStatus=new Map<string,string>();
const thawabetLeadAdapter:LeadInboxWorkspace={key:company,readOnly,saveCallOutcome:inboxReadOnly?undefined:async(lead,input)=>{if(isReadOnlyPreview)throw Error('Saving is unavailable in preview.');await saveCompanyLeadAction('call-outcome',{...input,lead_id:lead.id,expected_status:lead.status,expected_date:lead.next_followup_date},company);},updateStatus:async(lead,status)=>{
 if(readOnly)throw Error('Status changes are unavailable in this inbox.');
 const key=JSON.stringify([lead.id,lead.status,status]);const requestId=pendingStatus.get(key)??crypto.randomUUID();pendingStatus.set(key,requestId);
 const response=await fetch(`/api/companies/${company}/update`,{method:'POST',signal:AbortSignal.timeout(40000),headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'lead.update',id:lead.id,requestId,expected:{status:lead.status},patch:{status}})});
 const data=await response.json();if(!response.ok||data.company!==company||data.id!==lead.id||data.saved!==true)throw Error('Status not confirmed. Refresh the lead and retry.');pendingStatus.delete(key);
 },href:path=>`/management/companies/${company}${path==='overview'?'':`?module=${encodeURIComponent(path)}`}`,
 read:async<T,>(url:string,signal?:AbortSignal):Promise<T>=>{
  const source=new URL(url,'https://preview.invalid');const query=new URLSearchParams(source.search);
  const history=query.get('view')==='history';query.set('view','lead-inbox');if(history)query.set('history','1');
  const response=await fetch(`/api/companies/${company}/read-model?${query}`,{cache:'no-store',signal});
  await requireCompanyRead(response,'leads');const data=await response.json();
  if(data.company!==company||(history?!Array.isArray(data.logs):!Array.isArray(data.rows)||!Number.isSafeInteger(data.total)))throw Error('Could not verify lead data.');
  return data as T;
 },
 openConversation:openLeadConversation,
};
return {adapter:thawabetLeadAdapter,openLeadConversation};
}
const legacy=createCompanyLeadAdapter('thawabet');
export const thawabetLeadAdapter=legacy.adapter,openLeadConversation=legacy.openLeadConversation;
export default function ThawabetLeadInbox({profile}:{profile?:{name:string;username:string;role:string;authUserId:string}}){
 const company=useWorkspaceCompany();const {adapter}=createCompanyLeadAdapter(company);const params=useSearchParams(),router=useRouter();
 const actor=profile?.authUserId?{username:profile.username,name:profile.name,admin:profile.role==='Admin'}:null;
 const select=(id:number|null)=>router.push(`/management/companies/${company}?module=leads${id===null?'':`&lead=${id}`}`,{scroll:false});
 return <><Toaster position="top-center"/><LeadInbox workspace={adapter} actor={actor} verifiedUserId={profile?.authUserId} selectedId={params.get('lead')} onSelect={select} onOpenConversation={async id=>router.push(`/management/companies/${company}?module=leads&conversation=${encodeURIComponent(id)}`)} onBack={()=>router.push(`/management/companies/${company}`)} actorUnavailable={!actor} onReconnect={()=>router.refresh()}/></>;
}
