import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import { requireMasterOwner } from '@/lib/security/master-owner';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { authConfiguration } from '@/lib/security/auth-config';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { workspaceReadOrigin, workspaceSameOrigin } from '@/lib/security/workspace-origin';

export const dynamic = 'force-dynamic';

async function handle(request:Request) {
  if (!centralCommunicationEnabled()) return new Response(null,{status:404,headers:privateHeaders});
  const write = request.method === 'POST';
  try {
    const allowedOrigin = write ? workspaceSameOrigin : workspaceReadOrigin;
    if (!allowedOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'ORIGIN_DENIED');
    if (write && process.env.PROBASHLINK_CENTRAL_WRITES_ENABLED !== 'true') throw new AccessError(403,'REGISTRY_WRITES_DISABLED');
    const config = await authConfiguration();
    if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const actor = await requireMasterOwner(request);
    let name = 'app_master_marketplace_agencies';
    const args:Record<string,unknown> = {p_org:actor.organizationId};
    if (write) {
      const body = await readJson(request,2048);
      if (Object.keys(body).some(key => !['id','name','registration','kind','publish'].includes(key)) ||
        typeof body.publish !== 'boolean' || !['recruiting','travel'].includes(String(body.kind))) {
        throw new AccessError(400,'INVALID_AGENCY');
      }
      Object.assign(args,{p_id:textField(body.id,60),p_name:textField(body.name,120),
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
    return Response.json(write ? {id:data} : {agencies:data},{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
export const GET = handle;
export const POST = handle;
