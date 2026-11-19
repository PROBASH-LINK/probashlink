import {ownerPilotOrigin} from '@/lib/security/owner-pilot';

export async function drainCommunicationAgent() {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.NEXT_PUBLIC_SUPABASE_URL!==ownerPilotOrigin) throw Error('CENTRAL_PROJECT_REQUIRED');
  const response=await fetch(ownerPilotOrigin+'/functions/v1/marketplace-channel/drain',{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(22000),
    headers:{Authorization:'Bearer '+key},
  });
  if (!response.ok) throw Error('WORKER_UNAVAILABLE');
}
