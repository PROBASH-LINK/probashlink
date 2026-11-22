 'use client';
import {useMemo} from 'react';
import FollowUpsWorkspace,{type FollowUpsAdapter} from '@/components/live-chat/FollowUpsWorkspace';
import {useWorkspaceCompany} from './CompanyRuntime';
import {companies,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {isReadOnlyPreview} from '@/lib/supabase';
import {readCompanyLeadCenter} from '@/lib/companies/lead-center-client';
import {companyReplyResponse} from '@/lib/companies/chat-delivery-fetch';
export function createCompanyFollowUps(company:IsolatedCompanyId){
const pending=new Map<string,string>();
async function save(input:Record<string,unknown>){
 const key=JSON.stringify(input),id=pending.get(key)??crypto.randomUUID();pending.set(key,id);
 const response=await fetch(`/api/companies/${company}/followups`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,request_id:id})});const data=await response.json();
 if(!response.ok||data.company!==company||!data.success)throw {code:data.error||'FOLLOWUP_NOT_SAVED'};
 pending.delete(key);window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));return data;
}
async function send(input:Record<string,unknown>){
 const context=await fetch(`/api/companies/${company}/followups?id=${encodeURIComponent(String(input.lead_id))}`,{cache:'no-store'});const value=await context.json();
 if(!context.ok||value.company!==company||!value.conversationId)return Response.json({success:false,error:value.error||'CONVERSATION_CONFLICT'},{status:409});
 const response=await fetch(`/api/companies/${company}/send?channel=whatsapp`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversationId:value.conversationId,body:input.message_text,requestId:input.request_id})});
 return companyReplyResponse(response,company,'whatsapp');
}
const followUpsAdapter:FollowUpsAdapter={company,readOnly:isReadOnlyPreview,save,send,name:companies[company].name,load:({period,page,search,country})=>readCompanyLeadCenter('followups',{period,page:String(page),search,country},undefined,company)};
return followUpsAdapter;
}
export const followUpsAdapter=createCompanyFollowUps('thawabet');
export default function ThawabetFollowUps({teamView=false}:{teamView?:boolean}){
 const company=useWorkspaceCompany(),workspace=useMemo(()=>createCompanyFollowUps(company),[company]);
 return <FollowUpsWorkspace workspace={workspace} teamView={teamView}/>;
}
