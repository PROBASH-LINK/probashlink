import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { agencyIntakeWritesEnabled, agencyRegistrationEnabled } from '@/lib/lead-routing/agency-intake-policy';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';

async function handle(request:Request) {
  if (!centralCommunicationEnabled()) return new Response(null,{status:404,headers:privateHeaders});
  const register = request.method === 'POST';
  const intake = request.method === 'PATCH';
  try {
    const allowedOrigin = register || intake ? workspaceSameOrigin : workspaceReadOrigin;
    if (!allowedOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    if (register && !agencyRegistrationEnabled())
      throw new AccessError(403,'REGISTRY_WRITES_DISABLED');
    if (intake && !agencyIntakeWritesEnabled()) throw new AccessError(403,'AGENCY_INTAKE_READ_ONLY');
    const config = await authConfiguration();
    if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const actor = await requireMasterOwner(request);
    let name = 'app_master_marketplace_agencies';
    const args:Record<string,unknown> = {p_org:actor.organizationId};
    if (intake) {
      const body = await readJson(request,512);
      if (new URL(request.url).search || Object.keys(body).length !== 3 ||
          typeof body.agency !== 'string' || body.agency.length > 60 || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(body.agency) ||
          typeof body.expected !== 'boolean' || typeof body.enabled !== 'boolean') throw new AccessError(400,'INVALID_AGENCY_INTAKE');
      const {data,error} = await actor.supabase.rpc('app_master_distribution_rule',{
        p_org:actor.organizationId,p_agency:body.agency,p_staff:null,p_expected:body.expected,p_enabled:body.enabled,
      });
      if (error?.code === '42501') throw new AccessError(403,'REGISTRY_ACCESS_DENIED');
      if (error?.code === '40001') throw new AccessError(409,'INTAKE_CHANGED');
      if (error?.code === '22023') throw new AccessError(400,'INVALID_AGENCY_INTAKE');
      if (error?.code === '55000') throw new AccessError(503,'CENTRAL_INTAKE_PAUSED');
      if (error || data !== body.enabled) throw new AccessError(503,'INTAKE_SAVE_UNCONFIRMED');
      return Response.json({agency:body.agency,receiving:data},{headers:privateHeaders});
    }
    if (register) {
      const body = await readJson(request,2048);
      if (Object.keys(body).length!==5 || Object.keys(body).some(key => !['id','name','registration','kind','publish'].includes(key)) ||
        typeof body.publish !== 'boolean' || (body.kind!=='recruiting' && body.kind!=='travel')) {
        throw new AccessError(400,'INVALID_AGENCY');
      }
      const id=textField(body.id,60);
      if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id) || ['all','new','demo'].includes(id)) {
        throw new AccessError(400,'INVALID_AGENCY');
      }
      Object.assign(args,{p_id:id,p_name:textField(body.name,120),
        p_registration:textField(body.registration,80,false),p_kind:body.kind,p_publish:body.publish});
      name = 'app_register_marketplace_agency';
    }
    const {data,error} = await actor.supabase.rpc(name,args);
    if (error) {
      if (error.code === '42501') throw new AccessError(403,'REGISTRY_ACCESS_DENIED');
      if (error.code === '23505') throw new AccessError(409,'AGENCY_ID_ALREADY_IN_USE');
      if (error.code === '22023') throw new AccessError(400,'INVALID_AGENCY');
      throw new AccessError(503,'REGISTRY_UNAVAILABLE');
    }
    if (register && data!==args.p_id) throw new AccessError(503,'REGISTRATION_UNCONFIRMED');
    return Response.json(register ? {id:data} : {agencies:data},{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export const GET = handle;
export const POST = handle;
export const PATCH = handle;
