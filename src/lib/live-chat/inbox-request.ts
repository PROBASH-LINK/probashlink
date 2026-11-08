import {AccessError} from '@/lib/security/access';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const timestamp=(value:unknown)=>typeof value==='string'&&value.length<=40&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
const controls=/[\u0000-\u001f\u007f]/;
export function readInboxRequest(params:URLSearchParams){
 const names=['q','channel','inbox','staff','stage','cursor','limit','conversation','view','eligible'];
 for(const name of params.keys())if(!names.includes(name)||params.getAll(name).length!==1)throw new AccessError(400,'INVALID_INBOX_QUERY');
 const eligible=params.get('eligible');
 if(eligible!==null&&!['0','1'].includes(eligible))throw new AccessError(400,'INVALID_INBOX_QUERY');
 const id=params.get('conversation');
 if(id!==null&&!uuid.test(id))throw new AccessError(400,'INVALID_CONVERSATION');
 const paged=['q','channel','inbox','staff','stage','cursor','limit'].some(name=>params.has(name));
 const q=(params.get('q')??'').trim(),channel=params.get('channel')??'all',inbox=params.get('inbox')??'all',staff=params.get('staff')??'all',stage=params.get('stage')??'all';
 if(q.length>1900||controls.test(q)||!['all','whatsapp','messenger','website','instagram'].includes(channel)||!['all','unread','mine','unassigned','followup','closed'].includes(inbox)||!staff||staff.length>200||controls.test(staff)||!['all','New','Active','Waiting','Follow-up','Closed'].includes(stage))throw new AccessError(400,'INVALID_INBOX_QUERY');
 const rawLimit=params.get('limit')??'100';
 if(!/^[1-9]\d{0,2}$/.test(rawLimit)||Number(rawLimit)>100)throw new AccessError(400,'INVALID_INBOX_QUERY');
 const rawCursor=params.get('cursor');let cursor:Record<string,unknown>|null=null;
 if(rawCursor!==null){
  try{const value:unknown=JSON.parse(rawCursor);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();cursor=value as Record<string,unknown>;
   if(rawCursor.length>700||Object.keys(cursor).sort().join(',')!=='at,ceiling,id,key,v'||cursor.v!==1||typeof cursor.id!=='string'||!uuid.test(cursor.id)||(cursor.at!==null&&!timestamp(cursor.at))||!timestamp(cursor.ceiling)||typeof cursor.key!=='string'||!/^[0-9a-f]{32}$/.test(cursor.key))throw Error();
  }catch{throw new AccessError(400,'INVALID_INBOX_CURSOR');}
 }
 // Keep cached older clients' unfiltered list size until they load the new UI.
 return paged?{paged:true,q,channel,inbox,staff,stage,limit:Number(rawLimit),cursor,...(eligible!==null?{eligible:eligible==='1'}:{}),...(id?{id}:{})}:id?{id}:{};
}
