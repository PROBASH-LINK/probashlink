import type {createServerSupabase} from '@/utils/supabase/server';
import {AccessError} from '@/lib/security/access';

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Row = Record<string,unknown>;
const row = (v:unknown):v is Row => typeof v==='object' && v!==null && !Array.isArray(v);
const decimal = (v:unknown):v is string => typeof v==='string' && /^[1-9]\d{0,18}$/.test(v);

export async function readRecordedInbox(client:Client, agency:string, scope:'agency'|'staff', query:URLSearchParams,
  id:string|null, before:string|null) {
  if (query.has('summary') || query.has('status') || query.has('staff') || query.has('profileBefore') ||
      (query.get('view')??'all')!=='all') throw new AccessError(503,'FULL_INBOX_NOT_READY');
  const {data,error}=await client.rpc('app_marketplace_recorded_inbox',{p_agency:agency,p_scope:scope,p_id:id,
    p_before:before,p_before_time:query.get('beforeTime'),p_before_event:query.get('beforeEvent')});
  if(error) throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:503,'RECORDED_INBOX_UNAVAILABLE');
  const valid=(v:unknown):v is Row=>row(v)&&Object.keys(v).every(k=>['agency','id','staff','version','open','channel','country','work'].includes(k))&&
    v.agency===agency&&decimal(v.id)&&typeof v.staff==='string'&&!!v.staff&&
    typeof v.version==='string'&&/^\d{1,19}$/.test(v.version)&&typeof v.open==='boolean'&&
    [v.country,v.work].every(x=>x===null||typeof x==='string')&&
    ['whatsapp','website','messenger','lead_ads'].includes(String(v.channel));
  const invalid=()=>new AccessError(503,'INVALID_RECORDED_INBOX');
  if(!row(data)||data.mode!=='recorded')throw invalid();
  if(!id){
    if(!Array.isArray(data.assignments)||data.assignments.length>50||!data.assignments.every(valid)||
       (data.nextBefore!==null&&(!decimal(data.nextBefore)||data.nextBefore!==data.assignments.at(-1)?.id)))throw invalid();
    return {mode:'recorded',assignments:data.assignments,nextBefore:data.nextBefore};
  }
  if(!valid(data.lead)||data.lead.id!==id||!Array.isArray(data.messages)||data.messages.length>50||
    data.messages.some(m=>!row(m)||Object.keys(m).some(k=>!['provider_event','occurred_at','kind','body'].includes(k))||typeof m.provider_event!=='string'||typeof m.kind!=='string'||
      typeof m.occurred_at!=='string'||!Number.isFinite(Date.parse(m.occurred_at))||(m.body!==null&&typeof m.body!=='string')))throw invalid();
  const last=data.messages.at(-1);
  if(data.next!==null&&(!row(data.next)||Object.keys(data.next).length!==2||!last||data.next.beforeTime!==last.occurred_at||data.next.beforeEvent!==last.provider_event))throw invalid();
  return {mode:'recorded',lead:data.lead,messages:data.messages,next:data.next};
}
