 'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import {companies,companyLabels,companyDetails,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {useMemo,type ReactNode} from 'react';
import {readCompanyLeadCenter,saveCompanyLeadAction} from '@/lib/companies/lead-center-client';
import {companyReplyResponse,createCompanyDeliveryFetch} from '@/lib/companies/chat-delivery-fetch';
import {verifiedThawabetInbox} from '@/lib/companies/thawabet-inbox';
import {readCompanyInboxPage,readCompanyChatReceipts,requireCompanyRead} from '@/lib/companies/chat-inbox';
import {InboxAccessError} from '@/lib/live-chat/inbox-pagination';
import {createCompanyInternalReactions} from '@/lib/companies/chat-reactions';
import Providers from '@/app/providers';
import ChatWorkspace,{type ChatCompanyAdapter,type Conversation,type ChatInboxData} from '@/components/live-chat/ChatWorkspace';
import {createCompanyLeadAdapter} from './ThawabetLeadInbox';
import {createCompanyFollowUps} from './ThawabetFollowUps';
import {createCompanyReaders} from '@/lib/companies/preview-reader';
import {mahmudaDashboardFontClass} from './mahmuda-dashboard-fonts';
import dynamic from 'next/dynamic';
const LeadReports=dynamic(()=>import('@/components/live-chat/LeadReports'),{loading:()=> <p role="status" className="p-6">Loading reports…</p>});
function chatConversation(value:unknown):Conversation{
 if(!value||typeof value!=='object')throw Error('Invalid agency conversation.');
 const row=value as Record<string,unknown>;
 if(typeof row.id!=='string'||typeof row.phone_number!=='string')throw Error('Invalid agency conversation.');
 return {...row,id:row.id,phone_number:row.phone_number,contact_name:typeof row.contact_name==='string'?row.contact_name:null,last_message:typeof row.last_message==='string'?row.last_message:null,last_message_at:typeof row.last_message_at==='string'?row.last_message_at:null,is_ai_active:row.is_ai_active===true};
}
function chatEligible(rows:Record<string,unknown>[]){
 return rows.map(row=>{if(typeof row.username!=='string'||typeof row.name!=='string')throw Error('Invalid agency staff.');return {username:row.username,name:row.name};});
}
export function createCompanyChatAdapter(company:IsolatedCompanyId,inboxReadOnly=false):ChatCompanyAdapter{
const readOnly=inboxReadOnly;
const {adapter:thawabetLeadAdapter,openLeadConversation}=createCompanyLeadAdapter(company,readOnly);
const followUpsAdapter=createCompanyFollowUps(company);const {readCompanyRows}=createCompanyReaders(company);
async function chatRead(query:URLSearchParams,signal?:AbortSignal){
 const response=await fetch(`/api/companies/${company}/read-model?${query}`,{cache:'no-store',signal});
 await requireCompanyRead(response);const data=await response.json();if(data.company!==company)throw new InboxAccessError('Could not verify agency chats.');return data;
}
async function listChats(){
 const rows:Conversation[]=[];let total:number|undefined;const query=new URLSearchParams({view:'chat'});
 do{const data=await chatRead(query);if(!Array.isArray(data.conversations)||!Number.isSafeInteger(data.total)||data.total<0||data.total>100000||(total!==undefined&&total!==data.total))throw Error('Invalid agency inbox.');total=data.total;
 if(!data.conversations.length&&rows.length<total!)throw Error('Incomplete agency inbox.');rows.push(...data.conversations.map(chatConversation));const last=data.conversations.at(-1);if(last){query.set('before',last.last_message_at||last.created_at);query.set('before_id',last.id);}
 }while(rows.length<total!);return rows;
}
async function groupList(before?:number){const query=new URLSearchParams({view:'group'});if(before!==undefined)query.set('before',String(before));const data=await chatRead(query);if(!Array.isArray(data.rows)||!Number.isSafeInteger(data.unread)||data.unread<0||typeof data.user_id!=='string')throw Error('Could not verify team messages.');return data;}
async function groupWrite(action:'send'|'read'|'chat_read',input:Record<string,unknown>){const response=await fetch(`/api/companies/${company}/group`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...input})});const data=await response.json();if(!response.ok||data.company!==company)throw Error('Could not save team message. Please retry.');return data;}
const reports={key:company,load:(filters:Record<string,string>,signal?:AbortSignal)=>readCompanyLeadCenter('report',filters,signal,company)};
async function groupReactionRequest(ids?:string[],id?:string,emoji?:string|null){
 const r=await fetch(`/api/companies/${company}/group-reactions${ids?`?${new URLSearchParams({ids:ids.join(',')})}`:''}`,ids?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,emoji})});
 const value=await r.json();if(!r.ok||value.company!==company)throw Error('Could not sync reactions.');return value;
}
const companyDeliveryFetch=createCompanyDeliveryFetch(fetch,company);
const customerRequest:typeof fetch=(input,init)=>{const source=new URL(String(input),'https://company.invalid');return fetch(`/api/companies/${company}/customer${source.search}`,init);};
function companyReactions(conversation:string){
 let pending:{id:string;emoji:string|null;request_id:string}|null=null;
 return {read:async()=>{const response=await fetch(`/api/companies/${company}/messaging?${new URLSearchParams({action:'reactions',conversation})}`,{cache:'no-store'});if(!response.ok)throw Error('Reactions unavailable');return response.json();},react:async(id:string,emoji:string|null)=>{
  if(pending&&(pending.id!==id||pending.emoji!==emoji))throw Error('Retry the unconfirmed reaction first.');
  pending??={id,emoji,request_id:crypto.randomUUID()};
  const response=await fetch(`/api/companies/${company}/messaging?action=reactions`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversation,...pending})});const value=await response.json();
  if(value.ok)pending=null;else if(value.state==='failed')pending=null;
  if(!response.ok||!value.ok)throw Error('Reaction not confirmed. Retry to check its status.');return value;
 }};
}
const messages:ChatCompanyAdapter['messages']=Object.assign(async(id:string,before?:{created_at:string;id:string},signal?:AbortSignal)=>{
 const query=new URLSearchParams({view:'chat',conversation:id});
 if(before){query.set('before',before.created_at);query.set('before_id',before.id);}
 const data=await chatRead(query,signal);
 if(data.conversationId!==id)throw new InboxAccessError('Could not verify the selected conversation.');
 if(!Array.isArray(data.messages))throw Error('Invalid agency history.');
 return data.messages;
},{readReceipts:(id:string,ids:string[],signal:AbortSignal)=>readCompanyChatReceipts(company,id,ids,signal)});
const adapter:ChatCompanyAdapter={...(company==='mahmuda'||company==='ayman'||company==='thawabet'?{callingCompany:company}:{}),showZeroLeadCount:(company==='mahmuda'||company==='ayman'),readInboxPage:(query,cursor,conversation,signal)=>readCompanyInboxPage(company,query,cursor,conversation,signal),assignmentHealth:()=>readCompanyLeadCenter('health',{},undefined,company),action:(action,data)=>saveCompanyLeadAction(action,data,company),reactions:companyReactions,internalReactions:conversation=>createCompanyInternalReactions(company,conversation),customerPanel:{request:customerRequest,leadHref:id=>`/management/agencies/${company}?module=leads&view=leads&lead=${id}`},deliveryFetch:companyDeliveryFetch,groupReactions:{read:ids=>groupReactionRequest(ids),react:(id,emoji)=>groupReactionRequest(undefined,id,emoji)},markRead:async(conversationId,through)=>{await groupWrite('chat_read',{conversationId,through});},mediaSource:(conversation,message)=>`/api/companies/${company}/media?${new URLSearchParams({conversation,message:message.id,at:message.created_at})}`,send:async(conversationId,body,requestId,channel='whatsapp')=>{
 const response=await fetch(`/api/companies/${company}/send?channel=${encodeURIComponent(channel)}`,{method:'POST',signal:AbortSignal.timeout(55000),headers:{'Content-Type':'application/json'},body:JSON.stringify({conversationId,body,requestId})});
 return companyReplyResponse(response,company,channel);
},groupCompany:company,groupList,groupSend:async(body,requestId)=>(await groupWrite('send',{body,requestId})).message,groupRead:async(messageId)=>{await groupWrite('read',{messageId});},name:companies[company].name,shortName:companyLabels[company],logo:companyDetails[company].logo,home:`/management/agencies/${company}`,
 href:href=>{const u=new URL(href,'https://preview.invalid');const query=new URLSearchParams(u.search);query.set('module','leads');return `/management/agencies/${company}?${query}`;},
 list:async()=>{
  if(company==='thawabet'){
   const response=await fetch('/api/companies/thawabet/chat-inbox',{cache:'no-store',signal:AbortSignal.timeout(15000)});
   await requireCompanyRead(response);
   const value=verifiedThawabetInbox(await response.json());
   return {...value,rows:value.rows.map(chatConversation),eligible:chatEligible(value.eligible),counts:value.counts as ChatInboxData['counts'],actor:{name:'',username:'',admin:false}};
  }
  const [chats,leads,overdue,group,controls]=await Promise.allSettled([listChats(),thawabetLeadAdapter.read<{total:number}>('/api/lead-center?status=new'),thawabetLeadAdapter.read<{total:number}>('/api/lead-center?status=overdue'),groupList(),readCompanyLeadCenter('controls',{},undefined,company)]);
  if(chats.status==='rejected')throw chats.reason;
  const rows=chats.value,unread=rows.reduce((sum,row)=>sum+Number(row.unread_count||0),0),newLeads=leads.status==='fulfilled'?leads.value.total:null,overdueCount=overdue.status==='fulfilled'?overdue.value.total:null,groupUnread=group.status==='fulfilled'?group.value.unread:null;
  return {rows,counts:{unread,newLeads,overdue:overdueCount,groupUnread,total:newLeads===null||overdueCount===null||groupUnread===null?null:unread+newLeads+overdueCount+groupUnread},actor:{name:'',username:'',admin:false},eligible:controls.status==='fulfilled'?controls.value.eligible:[],controlsAvailable:controls.status==='fulfilled'};
 },
 staff:()=>readCompanyRows('staff','module').then(rows=>rows.map(row=>{const id=Number(row.id);if(!Number.isSafeInteger(id)||id<1||typeof row.name!=='string'||(row.phone!=null&&typeof row.phone!=='string'))throw Error('Agency staff contact could not be verified.');return {id,name:row.name,phone:typeof row.phone==='string'?row.phone:null,image:null};})),
 messages,
 leads:{...thawabetLeadAdapter,href:path=>path==='overview'?`/management/agencies/${company}`:`/management/agencies/${company}?module=leads&view=${encodeURIComponent(path)}`,openConversation:openLeadConversation},followups:followUpsAdapter,reports:<LeadReports workspace={reports}/>,
};
if(!readOnly)return adapter;
return {
 ...adapter,inboxReadOnly:true,leads:{...adapter.leads,href:thawabetLeadAdapter.href},
 action:undefined,markRead:undefined,send:undefined,reactions:undefined,internalReactions:undefined,
 assignmentHealth:undefined,customerPanel:undefined,deliveryFetch:undefined,mediaSource:undefined,callingCompany:undefined,
};
}
export default function ThawabetChats({profile,embedded=false,inboxReadOnly=false,assignedInboxLink,nativeWhatsAppMode,centralInquiryEnabled}:{embedded?:boolean;centralInquiryEnabled?:boolean;inboxReadOnly?:boolean;assignedInboxLink?:ReactNode;nativeWhatsAppMode?:'native'|'read-only';profile:{name:string;username:string;role:string;authUserId?:string;identityScope?:'company'|'management'}}){
 const company=useWorkspaceCompany();
 const adapter=useMemo(()=>createCompanyChatAdapter(company,inboxReadOnly),[company,inboxReadOnly]);
 const scoped=useMemo(()=>{
  const actor={name:profile.name,username:profile.username,admin:profile.role==='Admin'};
  const readIdentity=profile.authUserId?{userId:profile.authUserId,username:profile.username,admin:actor.admin}:undefined;
  return {...adapter,
   leadCountScope:profile.authUserId?JSON.stringify([profile.authUserId,company,profile.username,profile.role]):undefined,
   leads:{...adapter.leads,readIdentity},
   list:async()=>({...await adapter.list(),draftScope:profile.authUserId?{userId:profile.authUserId,company}:null,actor}),
  };
 },[adapter,company,profile.authUserId,profile.name,profile.username,profile.role]);
 const centralChats=useMemo(()=>centralInquiryEnabled&&company==='mahmuda'&&profile.authUserId&&['Staff','Admin'].includes(profile.role)
  ? {actor:profile.authUserId,scope:profile.role==='Staff'?'staff' as const:'agency' as const}:undefined,[company,profile.authUserId,profile.role,centralInquiryEnabled]);
 const nativeWhatsApp=nativeWhatsAppMode?{company,
   actorId:nativeWhatsAppMode==='native' && profile.identityScope==='company' && ['Staff','Admin'].includes(profile.role) ? profile.authUserId?.toLowerCase() : undefined,
 }:undefined;
 const inbox=<Providers><ChatWorkspace embedded={embedded} centralChats={centralChats} workspace={scoped}
   assignedInboxLink={assignedInboxLink} nativeWhatsApp={nativeWhatsApp}/></Providers>;
 if(embedded)return inbox;
 return <main id="command-main" className={`flex h-dvh min-h-0 flex-col overflow-hidden bg-surface-white ${(company==='mahmuda'||company==='ayman')?mahmudaDashboardFontClass:''}`}>{inbox}</main>;
}
