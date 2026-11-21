import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { missingMasterRpc } from '@/lib/lead-routing/missing-master-rpc';
import { masterManagementReadOnly } from '@/lib/lead-routing/agency-intake-policy';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';

import { isCompanyId } from '@/lib/companies/catalog';
import { isSlaKind, supportsStaffReminder, validMinutes } from '@/lib/lead-routing/operations-policy';

export const dynamic = 'force-dynamic';
const pageReviewKey=(value:unknown):value is string=>typeof value==='string'&&/^page:[a-f0-9]{64}$/.test(value);
const issueKey=(v:unknown):v is string=>typeof v==='string' && /^(?:event:[0-9a-f]{64}|(?:send|agent):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(v);
const pageReviewTime=(value:unknown):value is string=>typeof value==='string'&&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)&&Number.isFinite(Date.parse(value));
async function handle(request: Request) {
  if (!centralCommunicationEnabled() || process.env.PROBASHLINK_MASTER_ROUTING_READ !== 'enabled')
    return new Response(null, {status:404,headers:privateHeaders});
  try {
    const write = request.method === 'POST';
    if (!(write ? workspaceSameOrigin : workspaceReadOrigin)(request,process.env.APP_ORIGIN))
      throw new AccessError(403,'INVALID_ORIGIN');
    if(write && masterManagementReadOnly()) throw new AccessError(403,'PREVIEW_READ_ONLY');
    const auth = await authConfiguration();
    if (auth.preview || auth.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const {supabase,organizationId} = await requireMasterOwner(request);
    const args: Record<string, unknown> = {p_org:organizationId};
    let rpc = 'app_master_communication';
    let queue=false;
    let timeline=false;
    let failures=false;
    let pageReviews=false;
    if (write) {
      if (!communicationWritesEnabled()) throw new AccessError(403,'RULE_WRITES_PAUSED');
      const body = await readJson(request,2048);
      if (body.action === 'sla-policy') {
        if (new URL(request.url).searchParams.size || Object.keys(body).length !== 6 ||
            !isCompanyId(body.agency) || !isSlaKind(body.kind) ||
            (!supportsStaffReminder(body.kind) && body.staffMinutes !== null) ||
            !Number.isSafeInteger(body.expected) || Number(body.expected) < 0 ||
            !validMinutes(body.staffMinutes) || !validMinutes(body.managerMinutes) ||
            (body.staffMinutes !== null && body.managerMinutes !== null && body.managerMinutes < body.staffMinutes))
          throw new AccessError(400,'INVALID_SLA_POLICY');
        const {data,error} = await supabase.rpc('app_master_marketplace_sla',{
          p_org:organizationId,p_agency:body.agency,p_kind:body.kind,p_expected:body.expected,
          p_staff_minutes:body.staffMinutes,p_manager_minutes:body.managerMinutes,
        });
        if (error) throw new AccessError(error.code==='40001'?409:error.code==='42501'?403:error.code==='22023'?400:503,'SLA_POLICY_UNAVAILABLE');
        return Response.json(data,{headers:privateHeaders});
      }
      if (body.action==='retry-inbound') {
        if (new URL(request.url).searchParams.size || Object.keys(body).length!==2 || !issueKey(body.issue) || !body.issue.startsWith('event:'))
          throw new AccessError(400,'INVALID_EVENT');
        const {data,error}=await supabase.rpc('app_master_marketplace_retry_event',{p_org:organizationId,p_issue_key:body.issue});
        if (error || data!==true) throw new AccessError(error?.code==='42501'?403:error?503:409,'EVENT_RETRY_UNAVAILABLE');
        return Response.json({state:'queued'},{headers:privateHeaders});
      }
      if(body.action==='recheck-messenger-owner'){
        if(new URL(request.url).searchParams.size||Object.keys(body).some(k=>!['action','eventKey'].includes(k))||!pageReviewKey(body.eventKey))
          throw new AccessError(400,'INVALID_PAGE_REVIEW');
        const {data:status,error}=await supabase.rpc('app_master_marketplace_reconcile_page',{p_org:organizationId,p_event_key:body.eventKey});
        if(error||!['pending_owner_review','recorded_original_thread'].includes(status))
          throw new AccessError(error?.code==='42501'?403:error?.code==='22023'?400:error?.code==='P0002'?404:503,'PAGE_REVIEW_UNAVAILABLE');
        return Response.json({status},{headers:privateHeaders});
      } else if (body.action==='transfer') {
        if (Object.keys(body).some(k=>!['action','id','approve'].includes(k)) || typeof body.id!=='string' ||
            !/^[1-9][0-9]{0,17}$/.test(body.id) || typeof body.approve!=='boolean') throw new AccessError(400,'INVALID_TRANSFER');
        rpc='app_master_review_marketplace_transfer';
        Object.assign(args,{p_id:body.id,p_approve:body.approve});
      } else {
      if (Object.keys(body).some(k=>!['agency','staff','expected','enabled'].includes(k)) ||
        typeof body.expected !== 'boolean' || typeof body.enabled !== 'boolean')
        throw new AccessError(400,'INVALID_RULE');
      rpc = 'app_master_distribution_rule';
      Object.assign(args,{p_agency:textField(body.agency,60),p_staff:body.staff===null?null:textField(body.staff,120),
        p_expected:body.expected,p_enabled:body.enabled});
      }
    } else {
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
      if (query.get('view')==='lead-ads') {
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
      return Response.json({items,canRetry:communicationWritesEnabled()&&!masterManagementReadOnly(),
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
    return Response.json(queue?{...data,canRetry:communicationWritesEnabled() && !masterManagementReadOnly() && process.env.PROBASHLINK_ROUTING_REVIEW==='enabled'}:data,{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export const GET=handle;
export const POST=handle;
