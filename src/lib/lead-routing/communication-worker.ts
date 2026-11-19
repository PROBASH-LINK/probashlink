import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {serviceHeaders} from '@/lib/lead-routing/project-refs.mjs';

export async function refreshCommunicationRoster() {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.NEXT_PUBLIC_SUPABASE_URL!==ownerPilotOrigin) throw Error('CENTRAL_PROJECT_REQUIRED');
  const response=await fetch(ownerPilotOrigin+'/rest/v1/rpc/app_marketplace_refresh_roster',{
    method:'POST',redirect:'error',cache:'no-store',headers:serviceHeaders(key),body:'{}',
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('ROSTER_REFRESH_UNAVAILABLE');
}

export async function drainCommunicationAgent() {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.NEXT_PUBLIC_SUPABASE_URL!==ownerPilotOrigin) throw Error('CENTRAL_PROJECT_REQUIRED');
  const response=await fetch(ownerPilotOrigin+'/functions/v1/marketplace-channel/drain',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(22000),
    headers:{Authorization:'Bearer '+key},
  });
  if (!response.ok) throw Error('WORKER_UNAVAILABLE');
}
