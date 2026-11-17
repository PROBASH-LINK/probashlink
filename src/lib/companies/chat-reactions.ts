import type {IsolatedCompanyId} from './catalog';
import type {ReactionAdapter} from '@/components/live-chat/TeamReactions';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const allowed=new Set(['👍','❤️','😂','😮','😢','🙏','✅']);

/** Messenger/website reactions are private team annotations, never provider sends. */
export function createCompanyInternalReactions(company:IsolatedCompanyId,conversation:string,transport:typeof fetch=fetch):ReactionAdapter{
 if(!uuid.test(conversation))throw Error('Invalid company conversation.');
 const endpoint=`/api/companies/${company}/conversation-reactions`;
 return {
  read:async ids=>{
   if(!ids.length||ids.length>200||new Set(ids).size!==ids.length||ids.some(id=>!uuid.test(id)))throw Error('Invalid company reaction selection.');
   const response=await transport(`${endpoint}?${new URLSearchParams({conversation,ids:ids.join(',')})}`,{cache:'no-store'});
   if(!response.ok)throw Error('Team reactions are unavailable for this company.');
   const value=await response.json(),targets=new Set(ids);
   if(value?.company!==company||value.conversationId!==conversation||typeof value.enabled!=='boolean'||!Array.isArray(value.rows)||value.rows.some((row:{target_id:string;emoji:string;mine:boolean})=>!row||!targets.has(row.target_id)||!allowed.has(row.emoji)||typeof row.mine!=='boolean'))throw Error('Could not verify company reactions.');
   return {enabled:value.enabled,rows:value.enabled?value.rows:[]};
  },
  react:async(id,emoji)=>{
   if(!uuid.test(id)||(emoji!==null&&!allowed.has(emoji)))throw Error('Invalid company reaction.');
   const response=await transport(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({conversation,id,emoji})});
   const value=await response.json();
   if(!response.ok||value?.company!==company||value.conversationId!==conversation||value.ok!==true)throw Error('Team reaction was not confirmed.');
   return {ok:true};
  },
 };
}
