import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { missingMasterRpc } from '@/lib/lead-routing/missing-master-rpc';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { privateHeaders, textField } from '@/lib/security/http';
import { workspaceReadOrigin } from '@/lib/security/workspace-origin';

import { isCompanyId } from '@/lib/companies/catalog';

export const dynamic = 'force-dynamic';
const pageReviewKey=(value:unknown):value is string=>typeof value==='string'&&/^page:[a-f0-9]{64}$/.test(value);
const issueKey=(v:unknown):v is string=>typeof v==='string' && /^(?:event:[0-9a-f]{64}|(?:send|agent):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(v);
const pageReviewTime=(value:unknown):value is string=>typeof value==='string'&&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
async function handle(request: Request) {
  if (request.method === 'POST') return Response.json({error:'META_CHANNEL_DISCONNECTED'},{status:410,headers:privateHeaders});
  if (!centralCommunicationEnabled() || process.env.PROBASHLINK_MASTER_ROUTING_READ !== 'enabled')
    return new Response(null, {status:404,headers:privateHeaders});
  try {
    if (!workspaceReadOrigin(request,process.env.APP_ORIGIN))
      throw new AccessError(403,'INVALID_ORIGIN');
    const auth = await authConfiguration();
    if (auth.preview || auth.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const {supabase,organizationId} = await requireMasterOwner(request);
    const args: Record<string, unknown> = {p_org:organizationId};
    let rpc = 'app_master_communication';
    let queue=false;
    let timeline=false;
    let failures=false;
    let pageReviews=false;
    const query = new URL(request.url).searchParams;
    if (query.get('view') === 'operations') {
      if ([...query.keys()].some(k=>!['agency','view'].includes(k) || query.getAll(k).length!==1) ||
          (query.has('agency') && !isCompanyId(query.get('agency')))) throw new AccessError(400,'INVALID_SCOPE');
      const scope = {p_org:organizationId,p_agency:query.get('agency')};
      const [operations,distribution] = await Promise.all([
        supabase.rpc('app_master_marketplace_operations',scope),
        supabase.rpc('app_master_communication',scope),
      ]);
      if (operations.error || distribution.error) {
        const code = (operations.error ?? distribution.error)?.code;
        throw new AccessError(code==='42501'?403:code==='22023'?400:503,'OPERATIONS_UNAVAILABLE');
      }
      if (!Array.isArray(distribution.data?.agencies)) throw new AccessError(503,'OPERATIONS_UNAVAILABLE');
      const agencies = distribution.data.agencies.map((row:{id:string;name:string;assigned:number;responded:number})=>({
        id:row.id,name:row.name,assigned:row.assigned,responded:row.responded,
      }));
      return Response.json({...operations.data,agencies},{headers:privateHeaders});
    }
    if (query.get('view') === 'meta-activity') {
      if ([...query.keys()].some(k => !['agency','view'].includes(k) || query.getAll(k).length !== 1))
        throw new AccessError(400,'INVALID_SCOPE');
      const agency = query.has('agency') ? textField(query.get('agency'),60) : null;
      const {data,error} = await supabase.rpc('app_master_meta_channel_activity',{p_org:organizationId,p_agency:agency});
      if (error) throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:503,'META_ACTIVITY_UNAVAILABLE');
      return Response.json(data,{headers:privateHeaders});
    }
    if (query.get('view')==='wa-campaign-quality') {
      const agency=query.get('agency');
      if ([...query.keys()].some(k=>!['view','agency'].includes(k)||query.getAll(k).length!==1) ||
          (agency!==null&&!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(agency))) throw new AccessError(400,'INVALID_SCOPE');
      rpc='app_master_wa_campaign_quality';
      args.p_agency=agency;
    } else if (query.get('view')==='lead-ads') {
      const before=query.get('before'), agency=query.get('agency');
      if ([...query.keys()].some(k=>!['view','agency','before'].includes(k)||query.getAll(k).length!==1) ||
          (before!==null&&!/^[1-9][0-9]{0,17}$/.test(before)) ||
          (agency!==null&&!/^[a-z0-9][a-z0-9_-]{0,59}$/.test(agency))) throw new AccessError(400,'INVALID_SCOPE');
      rpc='app_master_lead_ads';
      Object.assign(args,{p_agency:agency,p_before:before});
    } else if (query.get('view')==='channel-failures') {
      const at=query.get('beforeTime'), key=query.get('beforeKey');
      if ([...query.keys()].some(k=>!['view','beforeTime','beforeKey'].includes(k)||query.getAll(k).length!==1)
        || (at===null)!==(key===null) || (at!==null && !pageReviewTime(at)) || (key!==null && !issueKey(key)))
        throw new AccessError(400,'INVALID_CURSOR');
      failures=true;rpc='app_master_marketplace_channel_failures';
      Object.assign(args,{p_before_time:at,p_before_key:key});
    } else if(query.get('view')==='messenger-ownership'){
      if([...query.keys()].some(k=>!['view','beforeTime','beforeEvent'].includes(k)||query.getAll(k).length!==1))
        throw new AccessError(400,'INVALID_SCOPE');
      const at=query.get('beforeTime'),event=query.get('beforeEvent');
      if((at===null)!==(event===null)||(at!==null&&!pageReviewTime(at))||(event!==null&&!pageReviewKey(event)))
        throw new AccessError(400,'INVALID_CURSOR');
      pageReviews=true;rpc='app_master_marketplace_page_reviews';
      Object.assign(args,{p_before_time:at,p_before_event:event});
    }else if(query.get('view')==='message-status'||query.get('view')==='inquiry-history'){
      if([...query.keys()].some(k=>!['view','id','beforeTime','beforeEvent'].includes(k)||query.getAll(k).length!==1)||
        !/^[1-9][0-9]{0,17}$/.test(query.get('id')??''))throw new AccessError(400,'INVALID_MESSAGE_SCOPE');
      const at=query.get('beforeTime'),event=query.get('beforeEvent');
      if((at===null)!==(event===null)||(at!==null&&(!Number.isFinite(Date.parse(at))||at.length>48))||
        (event!==null&&!/^msg:[a-f0-9]{64}$/.test(event)))throw new AccessError(400,'INVALID_CURSOR');
      timeline=query.get('view')==='message-status';
      rpc=timeline?'app_master_marketplace_message_status':'app_master_inquiry_timeline';
      Object.assign(args,{p_id:query.get('id'),p_before_time:at,p_before_event:event});
    }else if(query.get('view')==='handover'){
      if([...query.keys()].some(k=>!['view','before','agency'].includes(k)||query.getAll(k).length!==1)||
        (query.has('before')&&!/^[1-9][0-9]{0,17}$/.test(query.get('before')!)))throw new AccessError(400,'INVALID_CURSOR');
      queue=true;rpc='app_master_handover_queue';
      args.p_agency=query.has('agency')?textField(query.get('agency'),60):null;
      args.p_before=query.get('before');
    } else if (query.get('view')==='transfers') {
      if ([...query.keys()].some(k=>!['view','before'].includes(k)||query.getAll(k).length!==1) ||
          (query.has('before')&&!/^[1-9][0-9]{0,17}$/.test(query.get('before')!))) throw new AccessError(400,'INVALID_CURSOR');
      rpc='app_master_marketplace_transfers';args.p_before=query.get('before');
    } else {
    if ([...query.keys()].some(k=>k!=='agency') || query.getAll('agency').length>1) throw new AccessError(400,'INVALID_SCOPE');
    args.p_agency = query.has('agency') ? textField(query.get('agency'),60) : null;
    }
    const {data,error} = await supabase.rpc(rpc,args);
    if (failures && error && missingMasterRpc(error,'app_master_marketplace_channel_failures'))
      throw new AccessError(503,'CHANNEL_FAILURES_SCHEMA_UNAVAILABLE');
    if (error) throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:error.code==='40001'?409:503,'COMMUNICATION_UNAVAILABLE');
    if(failures){
      if(!Array.isArray(data) || data.length>50) throw new AccessError(503,'COMMUNICATION_UNAVAILABLE');
      const items=data.map(row=>{
        if(!issueKey(row.issue_key) || !pageReviewTime(row.occurred_at)) throw new AccessError(503,'COMMUNICATION_UNAVAILABLE');
        return {id:row.issue_key,at:row.occurred_at,reason:row.reason,code:row.diagnostic_code??null,channel:row.channel,
          inquiry:row.conversation,attempts:row.attempts,receipt:row.receipt_status};
      });
      const last=items.at(-1);
      return Response.json({items,canRetry:false,
        next:items.length===50 && last?{beforeTime:last.at,beforeKey:last.id}:null},{headers:privateHeaders});
    }
    if(pageReviews){
      if(!Array.isArray(data)||data.length>50)throw new AccessError(503,'COMMUNICATION_UNAVAILABLE');
      const items=data.map(row=>{
        if(!row||!pageReviewKey(row.event_key)||!pageReviewTime(row.occurred_at)||
          !['pending_owner_review','recorded_original_thread'].includes(row.status))throw new AccessError(503,'COMMUNICATION_UNAVAILABLE');
        return {id:row.event_key,at:row.occurred_at,status:row.status};
      });
      const last=items.at(-1);
      return Response.json({items,next:items.length===50&&last?{beforeTime:last.at,beforeEvent:last.id}:null},{headers:privateHeaders});
    }
    if(timeline){
      if(!Array.isArray(data))throw new AccessError(503,'COMMUNICATION_UNAVAILABLE');
      const items=data.map(({provider_event,occurred_at,source,channel,direction,delivery_status,delivery_at})=>
        ({provider_event,occurred_at,source,channel,direction,delivery_status,delivery_at}));
      const last=items.at(-1);
      return Response.json({items,next:items.length===50&&last?{beforeTime:last.occurred_at,beforeEvent:last.provider_event}:null},{headers:privateHeaders});
    }
    return Response.json(queue?{...data,canRetry:false}:data,{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export const GET=handle;
export const POST=handle;
