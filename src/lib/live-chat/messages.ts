export type ChatMessage = {
  id:string; content:string; created_at:string; sender_type:string;
  sender_name?:string|null; status?:string|null; delivery_error_code?:string|null;
  provider_status_at?:string|null; message_type?:string|null; media_url?:string|null;
  media?:Record<string,unknown>|null;
};
export const MESSAGE_PAGE_SIZE=60;
export const messageColumns='id,content,created_at,sender_name,sender_type,status,delivery_error_code,provider_status_at,message_type,media,media_url';
export function compareMessages(a:ChatMessage,b:ChatMessage){
  const time=Date.parse(a.created_at)-Date.parse(b.created_at);
  if(time)return time;
  const micros=(value:string)=>Number((value.match(/\.(\d+)/)?.[1]||'').padEnd(6,'0').slice(3,6));
  return micros(a.created_at)-micros(b.created_at)||a.id.localeCompare(b.id);
}
const ranks:Record<string,number>={sending:0,pending:0,accepted:1,sent:2,delivered:3,read:4};
// Stale polling and late receipt events must never turn a read tick back into sent.
export function mergeMessages(current:ChatMessage[],incoming:ChatMessage[]){
  if(!incoming.length)return current;
  const byId=new Map(current.map(m=>[m.id,m]));
  let changed=false,orderChanged=false;
  for(const row of incoming){
    const old=byId.get(row.id);let next={...old,...row};
    if(old){
      const stale=Boolean(old.provider_status_at&&row.provider_status_at&&Date.parse(old.provider_status_at)>Date.parse(row.provider_status_at));
      const lower=(ranks[row.status||'']??-1)<(ranks[old.status||'']??-1);
      if(stale||(old.status==='uncertain'&&['pending','sending'].includes(row.status||''))||(lower&&row.status!=='failed'&&row.status!=='needs_review'&&row.status!=='uncertain')||((old.status==='read'||old.status==='delivered')&&['failed','needs_review','uncertain'].includes(row.status||'')))next={...next,status:old.status,provider_status_at:old.provider_status_at,delivery_error_code:old.delivery_error_code};
    }
    // Polling returns fresh objects even when nothing changed. Preserve message
    // references so memoized media and the scroll anchor need no extra work.
    if(old&&JSON.stringify(old)===JSON.stringify(next))continue;
    changed=true;
    if(!old||old.created_at!==next.created_at)orderChanged=true;
    byId.set(row.id,next);
  }
  if(!changed)return current;
  const rows=[...byId.values()];
  return orderChanged?rows.sort(compareMessages):rows;
}
export function messageCursor(row:ChatMessage,direction:'older'|'newer'){
  if(!/^\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d)$/.test(row.created_at)||!/^[a-f0-9-]{36}$/i.test(row.id))throw new Error('Invalid history cursor');
  const op=direction==='older'?'lt':'gt';
  return `created_at.${op}.${row.created_at},and(created_at.eq.${row.created_at},id.${op}.${row.id})`;
}
export function messageDate(value:string,now=new Date()){
  const day=new Date(value),yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
  if(day.toDateString()===now.toDateString())return 'Today';
  if(day.toDateString()===yesterday.toDateString())return 'Yesterday';
  return day.toLocaleDateString([], {day:'numeric',month:'long',year:'numeric'});
}
export function safeLink(value:unknown){
  if(typeof value!=='string'||value.length>2048)return null;
  try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}
}
export function mediaLabel(message:ChatMessage){return typeof message.media?.filename==='string'?message.media.filename:({image:'Photo',sticker:'Sticker',audio:'Voice message',video:'Video',document:'Document',contacts:'Contact',location:'Location',template:'Template'}[message.message_type||'']||'Attachment');}

export function locationLink(media:Record<string,unknown>){
  const coordinate=(value:unknown)=>typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):NaN;
  const lat=coordinate(media.latitude),lng=coordinate(media.longitude);
  return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?`https://www.google.com/maps?q=${lat},${lng}`:null;
}
export function inboxTime(value:string|null,now=new Date()){
  if(!value)return '';
  const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
  const label=messageDate(value,now);
  return label==='Today'?date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):label==='Yesterday'?label:date.toLocaleDateString([], {day:'2-digit',month:'2-digit',year:'2-digit'});
}
// Only genuinely new inbound messages count, never older pages or receipt updates.
export function unseenIncoming(current:ChatMessage[],incoming:ChatMessage[]){
  const last=current.at(-1);if(!last)return [];
  const known=new Set(current.map(m=>m.id));
  return incoming.filter(m=>m.sender_type==='customer'&&!known.has(m.id)&&compareMessages(m,last)>0).map(m=>m.id);
}

/** Recover a company's backward-paged history before moving the newest cursor.
 * A failed/gapped read is never merged, so the next retry cannot skip messages.
 */
export async function readCompanyMessageTail(
 current:ChatMessage[],read:(before?:ChatMessage)=>Promise<ChatMessage[]>,pageSize=100,maxPages=20,
){
 const newest=await read();
 const boundary=current.at(-1);
 let rows=mergeMessages([],newest),batch=newest;
 if(!boundary)return rows;
 for(let page=1;batch.length===pageSize&&rows.length&&compareMessages(rows[0],boundary)>0;page++){
  if(page>=maxPages)throw Error('HISTORY_CATCHUP_INCOMPLETE');
  const cursor=rows[0];batch=await read(cursor);
  if(batch.some(row=>compareMessages(row,cursor)>=0))throw Error('INVALID_HISTORY_CURSOR');
  rows=mergeMessages(rows,batch);
 }
 return rows;
}

/** Reconcile receipts from older loaded pages without treating them as a new
 * history page or a new inbound message. An incomplete read is never merged. */
export async function readCompanyMessageRefresh(
 current:ChatMessage[],read:(before?:ChatMessage)=>Promise<ChatMessage[]>,
 readReceipts?:((ids:string[])=>Promise<ChatMessage[]>),
){
 const page=await readCompanyMessageTail(current,read);let rows=page;
 if(readReceipts){
  const refreshed=new Set(page.map(row=>row.id));
  const pending=current.filter(row=>!refreshed.has(row.id)&&row.sender_type!=='customer'&&!['read','failed'].includes(row.status||'')).map(row=>row.id);
  for(let index=0;index<pending.length;index+=100)rows=mergeMessages(rows,await readReceipts(pending.slice(index,index+100)));
 }
 return {page,rows};
}
