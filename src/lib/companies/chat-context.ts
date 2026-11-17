import type {IsolatedCompanyId} from './catalog';
import type {Lead} from '../live-chat/workspace';

/** Project only the already-authorized related lead fields used by the panel. */
export function verifiedCompanyRelatedLeads(value:unknown,company:IsolatedCompanyId,conversation:string):Lead[]{
 const data=value as {company?:unknown;conversationId?:unknown;previousLeads?:Lead[]};
 if(data?.company!==company||data.conversationId!==conversation||!Array.isArray(data.previousLeads)||data.previousLeads.length>5||new Set(data.previousLeads.map(row=>row?.id)).size!==data.previousLeads.length||
  data.previousLeads.some(row=>!row||!Number.isSafeInteger(row.id)||row.id<=0||['name','mobile','assigned_to','status','source'].some(key=>typeof row[key as keyof Lead]!=='string')))throw Error('Could not verify related company leads.');
 return data.previousLeads.map(({id,name,mobile,assigned_to,status,source,created_at})=>({id,name,mobile,assigned_to,status,source,...(typeof created_at==='string'?{created_at}:{})}));
}
