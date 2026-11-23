import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {workspaceReadOrigin} from '@/lib/security/workspace-origin';
import {readAgencyReviews} from '@/lib/marketplace/organization-review';

export const dynamic='force-dynamic';
/** Read-only review of the existing Master registry. Approval/provisioning is not implied. */
export async function GET(request:Request) {
  if(!centralCommunicationEnabled())return new Response(null,{status:404,headers:privateHeaders});
  try {
    if(new URL(request.url).search)throw new AccessError(400,'INVALID_FILTER');
    if(!workspaceReadOrigin(request,process.env.APP_ORIGIN))throw new AccessError(403,'ORIGIN_DENIED');
    const config=await authConfiguration();
    if(config.preview||config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    const actor=await requireMasterOwner(request);
    const {data,error}=await actor.supabase.rpc('app_master_marketplace_agencies',{p_org:actor.organizationId});
    if(error)throw new AccessError(error.code==='42501'?403:503,error.code==='42501'?'REGISTRY_ACCESS_DENIED':'REGISTRY_UNAVAILABLE');
    return Response.json({agencies:readAgencyReviews(data)},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
