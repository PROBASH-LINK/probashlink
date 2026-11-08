import { loadOverview } from '@/lib/dashboard/load-overview';
import { AccessError } from '@/lib/security/access';
import { privateHeaders } from '@/lib/security/http';

export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  const started=Date.now();
  try {
    return Response.json(await loadOverview(request), { headers: privateHeaders });
  } catch (error) {
    console.error('[dashboard-overview]',{elapsedMs:Date.now()-started,code:error instanceof AccessError?error.code:'READ_FAILED'});
    const status = error instanceof AccessError ? error.status : 503;
    return Response.json({ error: status === 401 || status === 403 ? 'SIGN_IN_REQUIRED' : 'OVERVIEW_UNAVAILABLE',
      message: 'Dashboard-এর বর্তমান ডাটা পাওয়া যায়নি। আবার চেষ্টা করুন।' }, { status, headers: privateHeaders });
  }
}
