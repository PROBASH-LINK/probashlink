import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';

import { isCompanyId } from '@/lib/companies/catalog';
import { isSlaKind, supportsStaffReminder, validMinutes } from '@/lib/lead-routing/operations-policy';

export const dynamic = 'force-dynamic';
async function handle(request: Request) {
  if (!centralCommunicationEnabled() || process.env.PROBASHLINK_MASTER_ROUTING_READ !== 'enabled')
    return new Response(null, {status:404,headers:privateHeaders});
  try {
    const write = request.method === 'POST';
    if (!(write ? workspaceSameOrigin : workspaceReadOrigin)(request,process.env.APP_ORIGIN))
      throw new AccessError(403,'INVALID_ORIGIN');
    const auth = await authConfiguration();
    if (auth.preview || auth.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const {supabase,organizationId} = await requireMasterOwner(request);
    const args: Record<string, unknown> = {p_org:organizationId};
    let rpc = 'app_master_communication';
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
      if (body.action==='transfer') {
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
      if (query.get('view')==='transfers') {
        if ([...query.keys()].some(k=>!['view','before'].includes(k)||query.getAll(k).length!==1) ||
            (query.has('before')&&!/^[1-9][0-9]{0,17}$/.test(query.get('before')!))) throw new AccessError(400,'INVALID_CURSOR');
        rpc='app_master_marketplace_transfers';args.p_before=query.get('before');
      } else {
      if ([...query.keys()].some(k=>k!=='agency') || query.getAll('agency').length>1) throw new AccessError(400,'INVALID_SCOPE');
      args.p_agency = query.has('agency') ? textField(query.get('agency'),60) : null;
      }
    }
    const {data,error} = await supabase.rpc(rpc,args);
    if (error) throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:error.code==='40001'?409:503,'COMMUNICATION_UNAVAILABLE');
    return Response.json(data,{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export const GET=handle;
export const POST=handle;
