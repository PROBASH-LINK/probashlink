import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import {drainCommunicationAgent,refreshCommunicationOperations,refreshCommunicationRoster,retryCommunicationEvents} from '@/lib/lead-routing/communication-worker';
import {privateHeaders} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {validCron} from '@/lib/security/secrets';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=40;

export async function GET(request:Request) {
  const result=(state:string,status=200)=>Response.json({state},{status,headers:privateHeaders});
  if (!validCron(request,process.env.CRON_SECRET)) return result('unauthorized',401);
  if (process.env.VERCEL_ENV!=='production' || previewRuntime(process.env) || !centralCommunicationEnabled()) return result('disabled');
  const jobs = await Promise.allSettled([
    retryCommunicationEvents(),
    refreshCommunicationOperations(),
    refreshCommunicationRoster().then(async () => {
      if (process.env.PROBASHLINK_MARKETPLACE_AGENT_MODE==='enabled') await drainCommunicationAgent();
    }),
  ]);
  return jobs.some(job=>job.status==='rejected') ? result('retry',503) : result('processed');
}
