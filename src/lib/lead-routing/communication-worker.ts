import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {serviceHeaders} from '@/lib/lead-routing/project-refs.mjs';

async function runCentralJob(rpc: 'app_marketplace_refresh_roster' | 'app_marketplace_operations_tick') {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.NEXT_PUBLIC_SUPABASE_URL!==ownerPilotOrigin) throw Error('CENTRAL_PROJECT_REQUIRED');
  const response=await fetch(ownerPilotOrigin+'/rest/v1/rpc/'+rpc,{
    method:'POST',redirect:'error',cache:'no-store',headers:serviceHeaders(key),body:'{}',
    signal:AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('CENTRAL_JOB_UNAVAILABLE');
}

export const refreshCommunicationRoster = () => runCentralJob('app_marketplace_refresh_roster');
export const refreshCommunicationOperations = () => runCentralJob('app_marketplace_operations_tick');

async function runChannelWorker(action: 'drain' | 'retry-events') {
  const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || process.env.NEXT_PUBLIC_SUPABASE_URL!==ownerPilotOrigin) throw Error('CENTRAL_PROJECT_REQUIRED');
  const response=await fetch(ownerPilotOrigin+'/functions/v1/marketplace-channel/'+action,{
    method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(22000),
    headers:{Authorization:'Bearer '+key},
  });
  if (!response.ok) throw Error('WORKER_UNAVAILABLE');
}

export const drainCommunicationAgent = () => runChannelWorker('drain');
export const retryCommunicationEvents = () => runChannelWorker('retry-events');
