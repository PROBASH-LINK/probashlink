import type {IsolatedCompanyId} from './catalog';
import {InboxAccessError,inboxListUrl,verifyInboxPayload,type InboxPayload,type InboxQuery} from '../live-chat/inbox-pagination';
import {draftScopeKey,type DraftScope} from '../live-chat/draft-store';
import type {ChatMessage} from '../live-chat/messages';

type CompanyCounts={unread:number;newLeads:number;overdue:number;groupUnread:number;total:number};
export type CompanyInboxPayload<Row> = InboxPayload<Row> & {company:IsolatedCompanyId;counts:CompanyCounts;controlsAvailable:boolean;draftScope:DraftScope};

/** Access loss must clear the former actor's data, rather than look like an ordinary offline refresh. */
export async function requireCompanyRead(response:Response,kind:'chats'|'leads'='chats'){
 if(response.ok)return;
 if(response.status===401)throw new InboxAccessError(`Your session is no longer valid. Sign in again to load company ${kind}.`);
 if(response.status===403)throw new InboxAccessError(`Your account does not have access to these company ${kind}.`);
 if(response.status===404)throw new InboxAccessError(`The requested company ${kind} could not be found (404).`);
 if(response.status===400)throw Error('The filter or page could not be read (400). Reset the filters and retry.');
 if(response.status===503){
  const failure=await response.json().catch(()=>null);
  switch(failure?.error){
   case 'COMPANY_SETUP_PENDING':
   case 'COMPANY_DATA_NOT_CONFIGURED':
   case 'COMPANY_DESTINATION_ISSUER_NOT_VERIFIED':
    throw Error('The company data connection is not configured (503). Contact your workspace administrator.');
   case 'SNAPSHOT_OWNERSHIP_UNVERIFIED':
    throw new InboxAccessError('Company records are waiting for ownership verification. Please retry.');
   case 'COMPANY_DATA_AUTHORIZATION_UNAVAILABLE':
   case 'AUTH_UNAVAILABLE':
    throw new InboxAccessError('Company access could not be verified (503). Please retry.');
  }
 }
 throw Error(`Could not load company ${kind} (${response.status}). Please retry.`);
}

export function verifyCompanyInboxPage<Row extends {id:string|null}>(value:unknown,company:IsolatedCompanyId,expectedPageSize=100):CompanyInboxPayload<Row>{
 const data=value as CompanyInboxPayload<Row>;
 if(data?.company!==company)throw new InboxAccessError('Could not verify company chat access. Please refresh.');
 const verified=verifyInboxPayload(data,expectedPageSize);
 const validRow=(row:Row)=>{const record=row as Record<string,unknown>;return typeof record.phone_number==='string'&&Boolean(record.phone_number)&&typeof record.is_ai_active==='boolean'&&
  ['contact_name','last_message','last_message_at','last_customer_message_at','assigned_staff'].every(key=>record[key]==null||typeof record[key]==='string')&&
  (record.unread_count==null||Number.isSafeInteger(record.unread_count)&&Number(record.unread_count)>=0)&&
  (record.lead_id==null||Number.isSafeInteger(record.lead_id)&&Number(record.lead_id)>0);};
 if(data.rows.some(row=>!validRow(row))||(data.selected&&!validRow(data.selected)))throw Error('Could not verify company chat rows.');
 if(!draftScopeKey(data.draftScope)||data.draftScope.company!==company)throw new InboxAccessError('Could not verify company chat identity. Please refresh.');
 if(!data.counts||['unread','newLeads','overdue','groupUnread','total'].some(key=>!Number.isSafeInteger(data.counts[key as keyof CompanyCounts])||data.counts[key as keyof CompanyCounts]<0)||
  data.counts.total!==data.counts.unread+data.counts.newLeads+data.counts.overdue+data.counts.groupUnread||typeof data.controlsAvailable!=='boolean'||!Array.isArray(data.eligible))throw Error('Could not verify company inbox.');
 return {...data,...verified,eligible:data.controlsAvailable?data.eligible:[]};
}

export async function readCompanyInboxPage<Row extends {id:string|null}>(company:IsolatedCompanyId,query:InboxQuery,cursor:string|null,conversation:string|null,signal:AbortSignal,transport:typeof fetch=fetch){
 const source=new URL(inboxListUrl(query,{cursor,conversation}),'https://company.invalid');
 source.searchParams.set('view','chat-inbox');
 const response=await transport(`/api/companies/${company}/read-model?${source.searchParams}`,{cache:'no-store',signal});
 await requireCompanyRead(response);
 return verifyCompanyInboxPage<Row>(await response.json(),company);
}

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export async function openCompanyLeadConversation(company:IsolatedCompanyId,leadId:number,readOnly:boolean,transport:typeof fetch=fetch):Promise<string>{
 if(!Number.isSafeInteger(leadId)||leadId<1)throw Error('Invalid lead.');
 const path=`/api/companies/${company}/lead-chat`;
 const lookup=await transport(`${path}?id=${leadId}`,{cache:'no-store'});
 await requireCompanyRead(lookup,'leads');
 const existing=await lookup.json();
 if(existing?.company!==company)throw new InboxAccessError('Could not verify the company conversation.');
 if(typeof existing.conversationId==='string'&&uuid.test(existing.conversationId))return existing.conversationId;
 if(existing.conversationId!==null)throw Error('Could not verify the existing conversation.');
 if(readOnly)throw Error('No chat exists yet. Creating a chat requires write access.');
 const created=await transport(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lead_id:leadId})});
 const data=await created.json();
 if(!created.ok||data?.company!==company||typeof data.conversationId!=='string'||!uuid.test(data.conversationId))throw Error('Could not open this chat. Please retry or ask your administrator.');
 return data.conversationId;
}

export async function readCompanyChatReceipts(company:IsolatedCompanyId,conversation:string,ids:string[],signal:AbortSignal,transport:typeof fetch=fetch):Promise<ChatMessage[]>{
 if(!uuid.test(conversation)||!ids.length||ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw Error('Invalid receipt selection.');
 const response=await transport(`/api/companies/${company}/read-model?${new URLSearchParams({view:'chat-receipts',conversation,ids:ids.join(',')})}`,{cache:'no-store',signal});
 await requireCompanyRead(response);
 const value=await response.json(),requested=new Set(ids);
 if(value?.company!==company||value.conversationId!==conversation)throw new InboxAccessError('Could not verify the selected conversation.');
 if(!Array.isArray(value.messages)||value.messages.length>ids.length||new Set(value.messages.map((row:ChatMessage)=>row?.id)).size!==value.messages.length||
  value.messages.some((row:ChatMessage)=>!row||!requested.has(row.id)||typeof row.created_at!=='string'||typeof row.content!=='string'||!['staff','ai','admin','agent','system'].includes(row.sender_type)))throw Error('Could not verify company message status.');
 return value.messages;
}
