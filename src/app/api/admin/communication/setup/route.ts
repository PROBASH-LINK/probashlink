import { isCompanyId } from '@/lib/companies/catalog';
import { centralCommunicationEnabled, communicationWritesEnabled } from '@/lib/lead-routing/communication-mode';
import { masterManagementReadOnly } from '@/lib/lead-routing/agency-intake-policy';
import { missingMasterRpc } from '@/lib/lead-routing/missing-master-rpc';
import { AccessError, accessFailure } from '@/lib/security/access';
import { authConfiguration } from '@/lib/security/auth-config';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';
const bad = () => new AccessError(400, 'INVALID_ROUTING_SETUP');
function fields(body:Record<string,unknown>, keys:string[]) {
  if (Object.keys(body).some(key=>!keys.includes(key)) || keys.some(key=>!Object.hasOwn(body,key))) throw bad();
  if (typeof body.revision!=='string' || !/^[a-f0-9]{64}$/.test(body.revision)) throw bad();
}
function timestamp(value:unknown) {
  if (value===null) return null;
  if (typeof value!=='string' || value.length>36 || !Number.isFinite(Date.parse(value))) throw bad();
  return new Date(value).toISOString();
}
async function handle(request:Request) {
  if (!centralCommunicationEnabled() || process.env.PROBASHLINK_MASTER_ROUTING_READ!=='enabled')
    return new Response(null,{status:404,headers:privateHeaders});
  try {
    const write=request.method==='POST';
    if (!(write?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN)) throw new AccessError(403,'INVALID_ORIGIN');
    if(write && masterManagementReadOnly()) throw new AccessError(403,'PREVIEW_READ_ONLY');
    if (write && !communicationWritesEnabled()) throw new AccessError(403,'ROUTING_SETUP_PAUSED');
    const query=new URL(request.url).searchParams;
    const history=!write && query.get('view')==='history';
    const agency=!write&&!history?query.get('agency'):null;
    if (history) {
      if ([...query.keys()].some(k=>!['view','before'].includes(k) || query.getAll(k).length!==1) ||
          (query.has('before') && !/^[1-9][0-9]{0,17}$/.test(query.get('before')!))) throw bad();
    } else if (query.size && (query.size!==1 || !isCompanyId(agency))) throw bad();
    const auth=await authConfiguration();
    if (auth.preview || auth.url!==ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const actor=await requireMasterOwner(request);
    let rpc=history?'app_master_routing_rule_history':'app_master_phase4_routing_setup';
    const args:Record<string,unknown>={p_org:actor.organizationId};
    if (history) args.p_before=query.get('before');
    if (write) {
      const body=await readJson(request,65536);
      if (body.action==='topic') {
        fields(body,['action','id','revision','bn','en','published','agencies']);
        if (!Array.isArray(body.agencies) || body.agencies.length>5 || body.agencies.some(v=>typeof v!=='string'||!isCompanyId(v)) ||
          new Set(body.agencies).size!==body.agencies.length || typeof body.published!=='boolean') throw bad();
        rpc='app_master_edit_information_topic';
        Object.assign(args,{p_id:textField(body.id,80),p_expected:body.revision,p_bn:textField(body.bn,180),
          p_en:textField(body.en,180),p_published:body.published,p_agencies:body.agencies});
      } else if (body.action==='staff_topics') {
        fields(body,['action','agency','staff','revision','mode','topics']);
        if (typeof body.agency!=='string' || !isCompanyId(body.agency) ||
          (body.mode!=='all' && body.mode!=='selected') || !Array.isArray(body.topics) ||
          body.topics.some(id=>typeof id!=='string' || id.length>80 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) ||
          (body.mode==='all' && body.topics.length!==0) || new Set(body.topics).size!==body.topics.length) throw bad();
        rpc='app_master_edit_staff_topics';
        Object.assign(args,{p_agency:body.agency,p_staff:textField(body.staff,120),p_expected:body.revision,
          p_mode:body.mode,p_topics:body.topics});
      } else if (body.action==='agency_receiving') {
        if (Object.keys(body).some(key=>!['action','agency','expected','enabled'].includes(key)) ||
          typeof body.agency!=='string' || !isCompanyId(body.agency) ||
          typeof body.expected!=='boolean' || typeof body.enabled!=='boolean') throw bad();
        rpc='app_master_distribution_rule';
        Object.assign(args,{p_agency:body.agency,p_staff:null,p_expected:body.expected,p_enabled:body.enabled});
      } else if (body.action==='duty') {
        const capacity=Object.hasOwn(body,'capacity');
        fields(body,['action','agency','staff','revision','source','available','start','end',...(capacity?['capacity']:[])]);
        if (typeof body.agency!=='string'||!isCompanyId(body.agency)||typeof body.available!=='boolean'||
          !['live_crm','declared_duty'].includes(String(body.source))) throw bad();
        rpc=capacity?'app_master_edit_communication_workload':'app_master_edit_communication_duty';
        if (capacity) {
          if (body.capacity!==null && (typeof body.capacity!=='number' || !Number.isInteger(body.capacity) ||
              body.capacity<0 || body.capacity>2147483647)) throw bad();
          args.p_capacity=body.capacity;
        }
        Object.assign(args,{p_agency:body.agency,p_staff:textField(body.staff,120),p_expected:body.revision,
          p_source:body.source,p_available:body.available,p_start:timestamp(body.start),p_end:timestamp(body.end)});
      } else throw bad();
    }
    let {data,error}=await actor.supabase.rpc(rpc,args);
    let basic=false;
    if(error && !write && !history && missingMasterRpc(error,rpc)) {
      ({data,error}=await actor.supabase.rpc('app_master_communication_setup',args));
      basic=true;
    }
    if (error) {
      const status=error.code==='42501'?403:error.code==='40001'?409:error.code==='22023'?400:503;
      const code=status===403?'MASTER_ROUTING_ACCESS_REQUIRED':status===409?'ROUTING_RULE_CHANGED':
        status===400?'INVALID_ROUTING_SETUP':['PGRST202','42883','42P01','42703'].includes(error.code)?'ROUTING_SCHEMA_UNAVAILABLE':'ROUTING_DATABASE_UNAVAILABLE';
      throw new AccessError(status,code);
    }
    if(basic || agency!==null) {
      if(!data || !Array.isArray(data.agencies)||!Array.isArray(data.topics)||!Array.isArray(data.staff))
        throw new AccessError(503,'ROUTING_DATABASE_UNAVAILABLE');
      if(agency!==null) {
        data={...data,agencies:data.agencies.filter((a:{id:string})=>a.id===agency),
          topics:data.topics.filter((t:{agencies:string[]})=>Array.isArray(t.agencies)&&t.agencies.includes(agency))
            .map((t:{agencies:string[]})=>({...t,agencies:[agency]})),
          staff:data.staff.filter((m:{agency:string})=>m.agency===agency)};
      }
      if(basic) return Response.json({mode:'basic',agencies:data.agencies,topics:data.topics,staff:data.staff},{headers:privateHeaders});
    }
    return Response.json(data,{headers:privateHeaders});
  } catch(error) {return accessFailure(error);}
}
export const GET=handle;
export const POST=handle;
